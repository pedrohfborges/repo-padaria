import { jsPDF } from 'jspdf';
import { Company, Product, SystemSettings } from '../../types';
import { getProductGramsPerUnit, getSettingPriceUnit } from '../lib/pricing';

export type PricingBasis = 'kg' | 'unit';
export type MonthlyClosingPeriod = 'all' | 'morning' | 'afternoon';

export interface ProductColumnConfig {
  productName: string;
  gramsPerUnit: number;
  price: number;
  pricingBasis: PricingBasis;
}

export interface MonthlyClosingDayRow {
  day: number;
  dateIso: string;
  dateDisplay: string; // DD/MM/YY
  dayOfWeek: number; // 0=Dom .. 6=Sab
  obs: string; // SABADO | DOMINGO | ''
  quantities: Record<string, number>;
}

export interface MonthlyClosingColumnSummary {
  productName: string;
  gramsPerUnit: number;
  pricingBasis: PricingBasis;
  totalUnits: number;
  totalKilos: number;
  price: number;
  subtotal: number;
}

export interface MonthlyClosingData {
  company: Company;
  monthStr: string; // YYYY-MM
  dueText: string;
  period: MonthlyClosingPeriod;
  columns: MonthlyClosingColumnSummary[];
  days: MonthlyClosingDayRow[];
  grandTotal: number;
}

export interface MonthlyClosingOptions {
  includePending: boolean;
  dueText: string;
  period?: MonthlyClosingPeriod;
  overrides?: Record<
    string,
    {
      gramsPerUnit?: number;
      price?: number;
      pricingBasis?: PricingBasis;
    }
  >;
}

export const formatBRL = (value: number): string =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatBRLZeroDash = (value: number): string => {
  if (Math.abs(value) < 0.005) return 'R$ -00';
  return formatBRL(value);
};

export const formatKilos = (value: number): string =>
  value.toLocaleString('pt-BR', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });

export const buildMonthlyClosingData = (
  company: Company,
  allProducts: Product[],
  monthStr: string,
  options: MonthlyClosingOptions
): MonthlyClosingData => {
  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthNumStr);
  const daysInMonth = new Date(year, month, 0).getDate();
  const shortYear = String(year).slice(-2);

  const period: MonthlyClosingPeriod = options.period || 'all';

  const monthOrders = company.orders.filter((order) => {
    const d = order.date.split('T')[0];
    if (!d.startsWith(`${monthStr}-`)) return false;
    if (period !== 'all') {
      const orderPeriod = order.period === 'afternoon' ? 'afternoon' : 'morning';
      if (orderPeriod !== period) return false;
    }
    if (options.includePending) {
      return order.status === 'confirmed' || order.status === 'pending';
    }
    return order.status === 'confirmed';
  });

  const columnNamesSet = new Set<string>();

  company.productSettings?.forEach((setting) => {
    if (setting.buys || setting.price > 0) {
      const prod = allProducts.find((p) => p.id === setting.productId);
      if (prod) columnNamesSet.add(prod.name);
    }
  });

  monthOrders.forEach((order) => {
    order.items.forEach((it) => {
      if (it.productName) columnNamesSet.add(it.productName);
    });
  });

  const columnNames = Array.from(columnNamesSet);

  const days: MonthlyClosingDayRow[] = [];
  const qtyByDate: Record<string, Record<string, number>> = {};

  monthOrders.forEach((order) => {
    const dateIso = order.date.split('T')[0];
    if (!qtyByDate[dateIso]) qtyByDate[dateIso] = {};
    order.items.forEach((it) => {
      qtyByDate[dateIso][it.productName] =
        (qtyByDate[dateIso][it.productName] || 0) + it.quantity;
    });
  });

  for (let day = 1; day <= daysInMonth; day++) {
    const dayStr = String(day).padStart(2, '0');
    const monthPadded = String(month).padStart(2, '0');
    const dateIso = `${year}-${monthPadded}-${dayStr}`;
    const dateDisplay = `${dayStr}/${monthPadded}/${shortYear}`;
    const dow = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
    const obs = dow === 6 ? 'SABADO' : dow === 0 ? 'DOMINGO' : '';

    days.push({
      day,
      dateIso,
      dateDisplay,
      dayOfWeek: dow,
      obs,
      quantities: qtyByDate[dateIso] || {},
    });
  }

  const columns: MonthlyClosingColumnSummary[] = columnNames.map((productName) => {
    const prod = allProducts.find((p) => p.name === productName);
    const setting = prod
      ? company.productSettings?.find((s) => s.productId === prod.id)
      : undefined;

    const priceUnit = getSettingPriceUnit(setting, prod);
    const override = options.overrides?.[productName];

    const pricingBasis: PricingBasis =
      override?.pricingBasis ?? (priceUnit === 'KG' ? 'kg' : 'unit');
    const gramsPerUnit = override?.gramsPerUnit ?? getProductGramsPerUnit(prod);

    let fallbackItemPrice = 0;
    for (const ord of monthOrders) {
      const found = ord.items.find(
        (it) => it.productName === productName && (it.price > 0 || (it.kgPrice || 0) > 0)
      );
      if (found) {
        fallbackItemPrice =
          pricingBasis === 'kg' && found.kgPrice && found.kgPrice > 0
            ? found.kgPrice
            : found.price;
        break;
      }
    }

    const defaultPrice = setting?.price && setting.price > 0 ? setting.price : fallbackItemPrice;
    const price = override?.price ?? defaultPrice;

    const totalUnits = days.reduce(
      (sum, row) => sum + (row.quantities[productName] || 0),
      0
    );
    const totalKilos = (totalUnits * gramsPerUnit) / 1000;
    const subtotal = pricingBasis === 'kg' ? totalKilos * price : totalUnits * price;

    return {
      productName,
      gramsPerUnit,
      pricingBasis,
      totalUnits,
      totalKilos,
      price,
      subtotal,
    };
  });

  const grandTotal = columns.reduce((sum, col) => sum + col.subtotal, 0);

  return {
    company,
    monthStr,
    dueText: options.dueText || 'C/APRES.',
    period,
    columns,
    days,
    grandTotal,
  };
};

const drawClosingPage = (
  doc: jsPDF,
  data: MonthlyClosingData,
  settings: SystemSettings
) => {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;
  const tableW = pageW - margin * 2;
  const numCols = data.columns.length;
  const dateColW = 24;
  const obsColW = 28;
  const prodAreaW = tableW - dateColW - obsColW;
  const prodColW = numCols > 0 ? prodAreaW / numCols : prodAreaW;

  const colXs: number[] = [margin];
  for (let i = 0; i < numCols; i++) {
    colXs.push(margin + dateColW + i * prodColW);
  }
  colXs.push(margin + dateColW + prodAreaW);

  const cellText = (
    text: string,
    x: number,
    y: number,
    w: number,
    h: number,
    opts?: { bold?: boolean; size?: number; color?: [number, number, number] }
  ) => {
    const size = opts?.size ?? 8;
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const rgb = opts?.color ?? [0, 0, 0];
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);
    doc.text(text, x + w / 2, y + h / 2 + size * 0.12, {
      align: 'center',
      maxWidth: w - 2,
    });
  };

  let y = 14;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.25);

  const issuerTitle =
    settings.companyName && settings.companyName !== 'Engenho do Pão'
      ? settings.companyName.toUpperCase()
      : 'PADARIA ENGENHO DO PÃO LTDA';

  // Row 1: Bakery title
  doc.rect(margin, y, tableW, 8);
  cellText(issuerTitle, margin, y, tableW, 8, {
    bold: true,
    size: 11,
    color: [220, 38, 38],
  });
  y += 8;

  // Row 2: Cliente + Turno
  doc.rect(margin, y, dateColW, 7);
  cellText('Cliente:', margin, y, dateColW, 7, { bold: true, size: 8.5 });
  doc.rect(margin + dateColW, y, prodAreaW, 7);
  cellText(data.company.name.toUpperCase(), margin + dateColW, y, prodAreaW, 7, {
    bold: true,
    size: 9.5,
  });
  doc.rect(margin + dateColW + prodAreaW, y, obsColW, 7);
  const shiftLabel =
    data.period === 'morning' ? 'MANHÃ' : data.period === 'afternoon' ? 'TARDE' : '';
  if (shiftLabel) {
    cellText(shiftLabel, margin + dateColW + prodAreaW, y, obsColW, 7, {
      bold: true,
      size: 8,
    });
  }
  y += 7;

  // Row 3: Spacer
  doc.rect(margin, y, tableW, 4);
  y += 4;

  // Row 4: CPF / CNPJ
  doc.rect(margin, y, dateColW, 6.5);
  cellText(data.company.type === 'PF' ? 'CPF:' : 'CNPJ:', margin, y, dateColW, 6.5, {
    size: 8,
  });
  doc.rect(margin + dateColW, y, prodAreaW, 6.5);
  cellText(
    data.company.type === 'PF'
      ? data.company.cpf || '—'
      : data.company.cnpj || '—',
    margin + dateColW,
    y,
    prodAreaW,
    6.5,
    { size: 8.5 }
  );
  doc.rect(margin + dateColW + prodAreaW, y, obsColW, 6.5);
  y += 6.5;

  // Row 5: Column headers
  const headerH = 7;
  doc.rect(margin, y, dateColW, headerH);
  cellText('DATAS', margin, y, dateColW, headerH, { size: 7.5 });
  data.columns.forEach((col, i) => {
    const cx = margin + dateColW + i * prodColW;
    doc.rect(cx, y, prodColW, headerH);
    cellText(col.productName.toUpperCase(), cx, y, prodColW, headerH, { size: 7 });
  });
  doc.rect(margin + dateColW + prodAreaW, y, obsColW, headerH);
  cellText('OBS', margin + dateColW + prodAreaW, y, obsColW, headerH, { size: 7.5 });
  y += headerH;

  // Days
  const rowH = 5.4;
  data.days.forEach((row) => {
    doc.rect(margin, y, dateColW, rowH);
    cellText(row.dateDisplay, margin, y, dateColW, rowH, { bold: true, size: 7.5 });

    data.columns.forEach((col, i) => {
      const cx = margin + dateColW + i * prodColW;
      doc.rect(cx, y, prodColW, rowH);
      const qty = row.quantities[col.productName] || 0;
      if (qty > 0) {
        cellText(String(qty), cx, y, prodColW, rowH, { size: 7.5 });
      }
    });

    doc.rect(margin + dateColW + prodAreaW, y, obsColW, rowH);
    if (row.obs) {
      cellText(row.obs, margin + dateColW + prodAreaW, y, obsColW, rowH, {
        bold: true,
        size: 7,
      });
    }
    y += rowH;
  });

  // SOMA
  const sumH = 6;
  doc.rect(margin, y, dateColW, sumH);
  cellText('SOMA', margin, y, dateColW, sumH, { bold: true, size: 8 });
  data.columns.forEach((col, i) => {
    const cx = margin + dateColW + i * prodColW;
    doc.rect(cx, y, prodColW, sumH);
    cellText(String(col.totalUnits), cx, y, prodColW, sumH, { bold: true, size: 8 });
  });
  doc.rect(margin + dateColW + prodAreaW, y, obsColW, sumH);
  y += sumH;

  // kilos / unidades row
  const hasKg = data.columns.some((c) => c.pricingBasis === 'kg');
  const hasUnit = data.columns.some((c) => c.pricingBasis === 'unit');
  const basisLabel = hasKg && hasUnit ? 'unid. / kilos' : hasUnit ? 'unidades' : 'kilos';

  doc.rect(margin, y, dateColW, sumH);
  cellText(basisLabel, margin, y, dateColW, sumH, { size: 7.5 });
  data.columns.forEach((col, i) => {
    const cx = margin + dateColW + i * prodColW;
    doc.rect(cx, y, prodColW, sumH);
    const valStr =
      col.pricingBasis === 'kg'
        ? hasUnit
          ? `${formatKilos(col.totalKilos)} kg`
          : formatKilos(col.totalKilos)
        : `${col.totalUnits} un`;
    cellText(valStr, cx, y, prodColW, sumH, { size: 7.5 });
  });
  doc.rect(margin + dateColW + prodAreaW, y, obsColW, sumH);
  y += sumH;

  // PREÇOS
  doc.rect(margin, y, dateColW, sumH);
  cellText('PREÇOS', margin, y, dateColW, sumH, { bold: true, size: 8 });
  data.columns.forEach((col, i) => {
    const cx = margin + dateColW + i * prodColW;
    doc.rect(cx, y, prodColW, sumH);
    cellText(
      `${formatBRL(col.price)}/${col.pricingBasis === 'kg' ? 'kg' : 'un'}`,
      cx,
      y,
      prodColW,
      sumH,
      { bold: true, size: 7.5 }
    );
  });
  doc.rect(margin + dateColW + prodAreaW, y, obsColW, sumH);
  y += sumH;

  // Subtotals
  data.columns.forEach((col, i) => {
    const cx = margin + dateColW + i * prodColW;
    doc.rect(cx, y, prodColW, sumH);
    cellText(formatBRLZeroDash(col.subtotal), cx, y, prodColW, sumH, {
      bold: true,
      size: 7.5,
    });
  });
  doc.rect(margin + dateColW + prodAreaW, y, obsColW, sumH);
  cellText(formatBRLZeroDash(0), margin + dateColW + prodAreaW, y, obsColW, sumH, {
    bold: true,
    size: 7.5,
  });
  y += sumH + 3.5;

  // TOTAL GERAL | VENC.
  const totalH = 7.5;
  const labelW = numCols >= 2 ? dateColW + prodColW : dateColW;
  const valW = numCols >= 2 ? prodColW : prodAreaW;
  const vencW = tableW - labelW - valW;

  doc.rect(margin, y, labelW, totalH);
  cellText('TOTAL GERAL', margin, y, labelW, totalH, { bold: true, size: 8.5 });
  doc.rect(margin + labelW, y, valW, totalH);
  cellText(formatBRL(data.grandTotal), margin + labelW, y, valW, totalH, {
    bold: true,
    size: 8.5,
  });
  doc.rect(margin + labelW + valW, y, vencW, totalH);
  cellText(`VENC.: ${data.dueText.toUpperCase() || 'C/APRES.'}`, margin + labelW + valW, y, vencW, totalH, {
    bold: true,
    size: 8.5,
  });
};

export const downloadMonthlyClosingPdf = (
  data: MonthlyClosingData,
  settings: SystemSettings
) => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawClosingPage(doc, data, settings);
  const safeName = data.company.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const shiftSuffix =
    data.period === 'morning' ? '_Manha' : data.period === 'afternoon' ? '_Tarde' : '';
  doc.save(`Fechamento_${safeName}_${data.monthStr}${shiftSuffix}.pdf`);
};

export const downloadBatchMonthlyClosingPdf = (
  reports: MonthlyClosingData[],
  settings: SystemSettings,
  monthStr: string,
  period: MonthlyClosingPeriod = 'all'
) => {
  if (reports.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  reports.forEach((rep, idx) => {
    if (idx > 0) doc.addPage();
    drawClosingPage(doc, rep, settings);
  });
  const shiftSuffix =
    period === 'morning' ? '_Manha' : period === 'afternoon' ? '_Tarde' : '';
  doc.save(`Fechamento_Todos_Clientes_${monthStr}${shiftSuffix}.pdf`);
};
