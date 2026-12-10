import { Ingredient, IngredientPriceEntry, IngredientUnit, Product, Recipe, RecipeIngredient } from '../../types';

export type MeasurementFamily = 'mass' | 'volume' | 'count';

export const UNIT_FAMILY: Record<IngredientUnit, MeasurementFamily> = {
  kg: 'mass',
  g: 'mass',
  L: 'volume',
  ml: 'volume',
  un: 'count',
};

/**
 * Multiplier to convert a unit into its family's smallest base unit:
 * - mass -> g (kg = 1000g, g = 1g)
 * - volume -> ml (L = 1000ml, ml = 1ml)
 * - count -> un (un = 1un)
 */
const UNIT_TO_BASE_FACTOR: Record<IngredientUnit, number> = {
  kg: 1000,
  g: 1,
  L: 1000,
  ml: 1,
  un: 1,
};

/**
 * Preferred display reference unit for normalized price comparison (R$ / kg, R$ / L, R$ / un).
 */
export const FAMILY_DISPLAY_UNIT: Record<MeasurementFamily, IngredientUnit> = {
  mass: 'kg',
  volume: 'L',
  count: 'un',
};

export const getCompatibleUnits = (unit: IngredientUnit): IngredientUnit[] => {
  const family = UNIT_FAMILY[unit];
  if (family === 'mass') return ['kg', 'g'];
  if (family === 'volume') return ['L', 'ml'];
  return ['un'];
};

export const areUnitsCompatible = (a: IngredientUnit, b: IngredientUnit): boolean =>
  UNIT_FAMILY[a] === UNIT_FAMILY[b];

export const convertQuantity = (
  quantity: number,
  fromUnit: IngredientUnit,
  toUnit: IngredientUnit
): number | null => {
  if (!Number.isFinite(quantity)) return null;
  if (!areUnitsCompatible(fromUnit, toUnit)) return null;
  if (fromUnit === toUnit) return quantity;
  const inBase = quantity * UNIT_TO_BASE_FACTOR[fromUnit];
  return inBase / UNIT_TO_BASE_FACTOR[toUnit];
};

export const normalizeTextKey = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

export const getLocalDateToday = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Normalizes legacy ingredients stored in localStorage before pricing fields existed.
 */
export const normalizeStoredIngredient = (raw: Partial<Ingredient> & { id: string; name: string }): Ingredient => {
  const defaultUnit: IngredientUnit = raw.defaultUnit || 'kg';
  const purchaseQuantity =
    typeof raw.purchaseQuantity === 'number' && raw.purchaseQuantity > 0
      ? raw.purchaseQuantity
      : 1;
  const currentPrice =
    typeof raw.currentPrice === 'number' && raw.currentPrice >= 0 ? raw.currentPrice : 0;

  let priceHistory: IngredientPriceEntry[] = Array.isArray(raw.priceHistory)
    ? raw.priceHistory
        .filter((h) => h && typeof h.price === 'number' && h.price >= 0)
        .map((h) => ({
          id: h.id || `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: h.date || getLocalDateToday(),
          price: h.price,
          purchaseQuantity:
            typeof h.purchaseQuantity === 'number' && h.purchaseQuantity > 0
              ? h.purchaseQuantity
              : purchaseQuantity,
          unit: h.unit || defaultUnit,
          notes: h.notes,
        }))
    : [];

  if (priceHistory.length === 0 && currentPrice > 0) {
    priceHistory = [
      {
        id: `ph-init-${raw.id}`,
        date: getLocalDateToday(),
        price: currentPrice,
        purchaseQuantity,
        unit: defaultUnit,
      },
    ];
  }

  priceHistory.sort((a, b) => a.date.localeCompare(b.date));

  return {
    id: raw.id,
    name: raw.name,
    defaultUnit,
    purchaseQuantity,
    currentPrice,
    priceHistory,
    notes: raw.notes,
  };
};

/**
 * Returns price per 1 reference unit (R$/kg for mass, R$/L for volume, R$/un for count).
 */
export const getPricePerDisplayUnit = (
  price: number,
  purchaseQuantity: number,
  unit: IngredientUnit
): { unitPrice: number; displayUnit: IngredientUnit } => {
  const displayUnit = FAMILY_DISPLAY_UNIT[UNIT_FAMILY[unit]];
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(purchaseQuantity) || purchaseQuantity <= 0) {
    return { unitPrice: 0, displayUnit };
  }
  const convertedQty = convertQuantity(purchaseQuantity, unit, displayUnit);
  if (!convertedQty || convertedQty <= 0) {
    return { unitPrice: 0, displayUnit };
  }
  return {
    unitPrice: price / convertedQty,
    displayUnit,
  };
};

/**
 * Calculates the exact cost of using `usedQuantity` of `usedUnit` for a given catalog Ingredient.
 */
export const calculateIngredientUsageCost = (
  ingredient: Ingredient | undefined,
  usedQuantity: number,
  usedUnit: IngredientUnit
): number | null => {
  if (!ingredient) return null;
  if (!Number.isFinite(usedQuantity) || usedQuantity <= 0) return 0;
  if (!Number.isFinite(ingredient.currentPrice) || ingredient.currentPrice <= 0) return 0;
  if (!Number.isFinite(ingredient.purchaseQuantity) || ingredient.purchaseQuantity <= 0) return null;

  const convertedUsedInPurchaseUnit = convertQuantity(usedQuantity, usedUnit, ingredient.defaultUnit);
  if (convertedUsedInPurchaseUnit === null) return null;

  return (convertedUsedInPurchaseUnit / ingredient.purchaseQuantity) * ingredient.currentPrice;
};

export const findCatalogIngredient = (
  recipeIng: Pick<RecipeIngredient, 'ingredientId' | 'name'>,
  catalogIngredients: Ingredient[]
): Ingredient | undefined => {
  if (recipeIng.ingredientId) {
    const byId = catalogIngredients.find((ci) => ci.id === recipeIng.ingredientId);
    if (byId) return byId;
  }
  const key = normalizeTextKey(recipeIng.name || '');
  if (!key) return undefined;
  return catalogIngredients.find((ci) => normalizeTextKey(ci.name) === key);
};

export interface RecipeCostBreakdown {
  totalBatchCost: number;
  unitCost: number;
  hasMissingPrice: boolean;
  hasUnlinkedIngredient: boolean;
  items: {
    id: string;
    name: string;
    quantity: number;
    unit: IngredientUnit;
    cost: number | null;
    catalogIngredient?: Ingredient;
  }[];
}

export const calculateRecipeCost = (
  recipe: Pick<Recipe, 'ingredients' | 'yieldQuantity'>,
  catalogIngredients: Ingredient[]
): RecipeCostBreakdown => {
  let totalBatchCost = 0;
  let hasMissingPrice = false;
  let hasUnlinkedIngredient = false;

  const items = recipe.ingredients.map((ing) => {
    const catalog = findCatalogIngredient(ing, catalogIngredients);
    if (!catalog) {
      hasUnlinkedIngredient = true;
      hasMissingPrice = true;
      return {
        id: ing.id,
        name: ing.name,
        quantity: ing.quantity,
        unit: ing.unit,
        cost: null,
        catalogIngredient: undefined,
      };
    }

    const cost = calculateIngredientUsageCost(catalog, ing.quantity, ing.unit);
    if (cost === null || catalog.currentPrice <= 0) {
      hasMissingPrice = true;
    }
    if (cost !== null) {
      totalBatchCost += cost;
    }

    return {
      id: ing.id,
      name: catalog.name,
      quantity: ing.quantity,
      unit: ing.unit,
      cost,
      catalogIngredient: catalog,
    };
  });

  const yieldQty = recipe.yieldQuantity > 0 ? recipe.yieldQuantity : 1;
  return {
    totalBatchCost,
    unitCost: totalBatchCost / yieldQty,
    hasMissingPrice,
    hasUnlinkedIngredient,
    items,
  };
};

export const findRecipeForProduct = (product: Product, recipes: Recipe[]): Recipe | undefined =>
  recipes.find(
    (r) =>
      r.productId === product.id ||
      normalizeTextKey(r.productName) === normalizeTextKey(product.name)
  );

export const getIngredientPriceTrend = (
  ingredient: Ingredient
): {
  currentDisplayPrice: number;
  displayUnit: IngredientUnit;
  previousChangePct: number | null;
  totalChangePct: number | null;
  minDisplayPrice: number;
  maxDisplayPrice: number;
  points: {
    id: string;
    date: string;
    rawPrice: number;
    purchaseQuantity: number;
    unit: IngredientUnit;
    displayUnitPrice: number;
    notes?: string;
  }[];
} => {
  const { unitPrice: currentDisplayPrice, displayUnit } = getPricePerDisplayUnit(
    ingredient.currentPrice,
    ingredient.purchaseQuantity,
    ingredient.defaultUnit
  );

  const sortedHistory = [...(ingredient.priceHistory || [])].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const points = sortedHistory
    .map((entry) => {
      const { unitPrice } = getPricePerDisplayUnit(entry.price, entry.purchaseQuantity, entry.unit);
      return {
        id: entry.id,
        date: entry.date,
        rawPrice: entry.price,
        purchaseQuantity: entry.purchaseQuantity,
        unit: entry.unit,
        displayUnitPrice: unitPrice,
        notes: entry.notes,
      };
    })
    .filter((p) => p.displayUnitPrice > 0);

  let previousChangePct: number | null = null;
  let totalChangePct: number | null = null;

  if (points.length >= 2) {
    const first = points[0].displayUnitPrice;
    const prev = points[points.length - 2].displayUnitPrice;
    const last = points[points.length - 1].displayUnitPrice;
    if (prev > 0) {
      previousChangePct = ((last - prev) / prev) * 100;
    }
    if (first > 0) {
      totalChangePct = ((last - first) / first) * 100;
    }
  }

  const allPrices = points.map((p) => p.displayUnitPrice);
  const minDisplayPrice = allPrices.length > 0 ? Math.min(...allPrices) : currentDisplayPrice;
  const maxDisplayPrice = allPrices.length > 0 ? Math.max(...allPrices) : currentDisplayPrice;

  return {
    currentDisplayPrice,
    displayUnit,
    previousChangePct,
    totalChangePct,
    minDisplayPrice,
    maxDisplayPrice,
    points,
  };
};

export const formatCurrencyBRL = (value: number, fractionDigits = 2): string => {
  if (!Number.isFinite(value)) return 'R$ 0,00';
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
};

export const formatSmartUnitCost = (value: number): string => {
  if (!Number.isFinite(value) || value <= 0) return 'R$ 0,00';
  if (value < 0.1) {
    return value.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 3,
      maximumFractionDigits: 4,
    });
  }
  return formatCurrencyBRL(value, 2);
};
