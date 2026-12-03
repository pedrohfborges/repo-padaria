import { CompanyProductSetting, Product, ProductPriceUnit } from '../../types';

export const getProductGramsPerUnit = (product?: Product): number => {
  if (product?.gramsPerUnit && product.gramsPerUnit > 0) {
    return product.gramsPerUnit;
  }
  return 50;
};

export const getSettingPriceUnit = (
  setting?: CompanyProductSetting,
  _product?: Product
): ProductPriceUnit => {
  if (setting?.priceUnit === 'KG' || setting?.priceUnit === 'UNID') {
    return setting.priceUnit;
  }
  return 'UNID';
};

export const getEffectiveOrderUnitPrice = (
  setting?: CompanyProductSetting,
  product?: Product
): number => {
  const basePrice = setting?.price || 0;
  if (basePrice <= 0) return 0;
  const priceUnit = getSettingPriceUnit(setting, product);
  if (priceUnit === 'KG') {
    const grams = getProductGramsPerUnit(product);
    return basePrice * (grams / 1000);
  }
  return basePrice;
};
