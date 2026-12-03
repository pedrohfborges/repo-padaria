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
  monthStr: string, // YYYY-MM
  options: MonthlyClosingOptions
): MonthlyClosingData => {
  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = Number(yearStr);
  const month = Number(monthNumStr); // 1..12
  const daysInMonth = new Date(year, month, 0).getDate();
  const shortYear = String(year).slice(-2);

  const period: MonthlyClosingPeriod = options.period || 'all';

  // Filter orders for this company, month, and optional shift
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

  // Collect columns: contracted products + products ordered in this month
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

  // Build day rows 1..daysInMonth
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

  // Build summaries per column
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

    // Fallback price from month order items if productSettings has 0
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

const drawMonthlyClosingPage = (
  doc: jsPDF,
  data: MonthlyClosingData,
  settings: SystemSettings
) => {
  const pageW = 210;
  const marginX = 10;
  const contentW = pageW - marginX * 2; // 190mm
  const startY = 10;

  const issuerName =
    settings.companyName && settings.companyName !== 'Engenho do Pão'
      ? settings.companyName.toUpperCase()
      : 'PADARIA ENGENHO DO PÃO LTDA';

  const cols = data.columns;
  const dateColW = 24;
  const obsColW = 24;
  const prodAreaW = contentW - dateColW - obsColW;
  const prodColW = cols.length > 0 ? prodAreaW / cols.length : prodAreaW;

  const colXs: number[] = [marginX];
  if (cols.length > 0) {
    cols.forEach((_, idx) => {
      colXs.push(marginX + dateColW + idx * prodColW);
    });
  } else {
    colXs.push(marginX + dateColW);
  }
  const obsX = marginX + dateColW + prodAreaW;

  const prodFontSize = cols.length > 6 ? 7 : cols.length > 4 ? 8 : 9;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.25);

  let y = startY;
  const headerRowH = 5.6;

  // Row 1: Bakery Header (Red Bold)
  doc.rect(marginX, y, contentW, 6.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(210, 0, 0);
  doc.text(issuerName, pageW / 2, y + 4.6, { align: 'center' });
  y += 6.5;

  // Row 2: Cliente
  doc.setTextColor(0, 0, 0);
  doc.rect(marginX, y, dateColW, headerRowH);
  doc.rect(marginX + dateColW, y, prodAreaW, headerRowH);
  doc.rect(obsX, y, obsColW, headerRowH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Cliente:', marginX + dateColW / 2, y + 4, { align: 'center' });
  doc.text(data.company.name.toUpperCase(), marginX + dateColW + prodAreaW / 2, y + 4, {
    align: 'center',
  });
  if (data.period !== 'all') {
    doc.setFontSize(8.5);
    doc.text(
      data.period === 'morning' ? 'MANHÃ' : 'TARDE',
      obsX + obsColW / 2,
      y + 4,
      { align: 'center' }
    );
  }
  y += headerRowH;

  // Row 3: Spacer
  doc.rect(marginX, y, contentW, 4);
  y += 4;

  // Row 4: CNPJ / CPF
  const docLabel = data.company.type === 'PF' ? 'CPF:' : 'CNPJ:';
  const docVal =
    data.company.type === 'PF'
      ? data.company.cpf || '—'
      : data.company.cnpj || '—';
  doc.rect(marginX, y, dateColW, headerRowH);
  doc.rect(marginX + dateColW, y, prodAreaW, headerRowH);
  doc.rect(obsX, y, obsColW, headerRowH);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(docLabel, marginX + dateColW / 2, y + 4, { align: 'center' });
  doc.text(docVal, marginX + dateColW + prodAreaW / 2, y + 4, { align: 'center' });
  y += headerRowH;

  // Table Column Headers
  const thH = 6.2;
  doc.setLineWidth(0.35);
  doc.rect(marginX, y, dateColW, thH);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('DATAS', marginX + dateColW / 2, y + 4.4, { align: 'center' });

  if (cols.length > 0) {
    cols.forEach((col, idx) => {
      const cx = marginX + dateColW + idx * prodColW;
      doc.rect(cx, y, prodColW, thH);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(prodFontSize);
      const truncated =
        col.productName.length > 18 && cols.length > 4
          ? col.productName.slice(0, 17) + '…'
          : col.productName;
      doc.text(truncated, cx + prodColW / 2, y + 4.3, { align: 'center' });
    });
  } else {
    doc.rect(marginX + dateColW, y, prodAreaW, thH);
    doc.setFontSize(8.5);
    doc.text('PRODUTOS', marginX + dateColW + prodAreaW / 2, y + 4.3, {
      align: 'center',
    });
  }

  doc.rect(obsX, y, obsColW, thH);
  doc.setFontSize(9.5);
  doc.text('OBS', obsX + obsColW / 2, y + 4.4, { align: 'center' });
  y += thH;

  // Day rows
  const dayRowH = 5.2;
  doc.setLineWidth(0.2);

  data.days.forEach((row) => {
    doc.rect(marginX, y, dateColW, dayRowH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(row.dateDisplay, marginX + dateColW / 2, y + 3.8, { align: 'center' });

    if (cols.length > 0) {
      cols.forEach((col, idx) => {
        const cx = marginX + dateColW + idx * prodColW;
        doc.rect(cx, y, prodColW, dayRowH);
        const qty = row.quantities[col.productName] || 0;
        if (qty > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          doc.text(String(qty), cx + prodColW / 2, y + 3.8, { align: 'center' });
        }
      });
    } else {
      doc.rect(marginX + dateColW, y, prodAreaW, dayRowH);
    }

    doc.rect(obsX, y, obsColW, dayRowH);
    if (row.obs) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(row.obs, obsX + obsColW / 2, y + 3.8, { align: 'center' });
    }
    y += dayRowH;
  });

  // Spacer line before totals
  y += 2;

  const footH = 5.6;
  doc.setLineWidth(0.25);

  // SOMA row
  doc.rect(marginX, y, dateColW, footH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('SOMA', marginX + dateColW / 2, y + 4, { align: 'center' });
  cols.forEach((col, idx) => {
    const cx = marginX + dateColW + idx * prodColW;
    doc.rect(cx, y, prodColW, footH);
    doc.text(String(col.totalUnits), cx + prodColW / 2, y + 4, { align: 'center' });
  });
  if (cols.length === 0) doc.rect(marginX + dateColW, y, prodAreaW, footH);
  doc.rect(obsX, y, obsColW, footH);
  y += footH;

  // kilos / unidades row (driven by pricingBasis of each column)
  const hasKgCol = cols.some((c) => c.pricingBasis === 'kg');
  const hasUnitCol = cols.some((c) => c.pricingBasis === 'unit');
  const basisRowLabel =
    hasKgCol && hasUnitCol ? 'unid. / kilos' : hasUnitCol ? 'unidades' : 'kilos';
  const footFontSize = cols.length > 5 ? 7 : cols.length > 4 ? 7.5 : 8.5;

  doc.rect(marginX, y, dateColW, footH);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(hasKgCol && hasUnitCol ? 7.5 : 9);
  doc.text(basisRowLabel, marginX + dateColW / 2, y + 4, { align: 'center' });
  cols.forEach((col, idx) => {
    const cx = marginX + dateColW + idx * prodColW;
    doc.rect(cx, y, prodColW, footH);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(footFontSize);
    const cellText =
      col.pricingBasis === 'kg'
        ? hasUnitCol
          ? `${formatKilos(col.totalKilos)} kg`
          : formatKilos(col.totalKilos)
        : `${col.totalUnits} un`;
    doc.text(cellText, cx + prodColW / 2, y + 4, { align: 'center' });
  });
  if (cols.length === 0) doc.rect(marginX + dateColW, y, prodAreaW, footH);
  doc.rect(obsX, y, obsColW, footH);
  y += footH;

  // PREÇOS row
  doc.rect(marginX, y, dateColW, footH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('PREÇOS', marginX + dateColW / 2, y + 4, { align: 'center' });
  cols.forEach((col, idx) => {
    const cx = marginX + dateColW + idx * prodColW;
    doc.rect(cx, y, prodColW, footH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(footFontSize);
    const unitSuffix = col.pricingBasis === 'kg' ? '/kg' : '/un';
    doc.text(`${formatBRL(col.price)}${unitSuffix}`, cx + prodColW / 2, y + 4, {
      align: 'center',
    });
  });
  if (cols.length === 0) doc.rect(marginX + dateColW, y, prodAreaW, footH);
  doc.rect(obsX, y, obsColW, footH);
  y += footH;

  // Subtotals row (R$ per product)
  cols.forEach((col, idx) => {
    const cx = marginX + dateColW + idx * prodColW;
    doc.rect(cx, y, prodColW, footH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(formatBRLZeroDash(col.subtotal), cx + prodColW / 2, y + 4, {
      align: 'center',
    });
  });
  if (cols.length === 0) doc.rect(marginX + dateColW, y, prodAreaW, footH);
  doc.rect(obsX, y, obsColW, footH);
  y += footH + 4;

  // TOTAL GERAL | value | VENC.
  doc.setLineWidth(0.35);
  const useGridFooter =
    cols.length >= 2 && contentW - (dateColW + prodColW * 2) >= 40;
  const labelW = useGridFooter ? dateColW + prodColW : contentW * 0.42;
  const valW = useGridFooter ? prodColW : contentW * 0.25;
  const vencW = contentW - labelW - valW;

  doc.rect(marginX, y, labelW, 6.4);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('TOTAL GERAL', marginX + labelW / 2, y + 4.4, { align: 'center' });

  doc.rect(marginX + labelW, y, valW, 6.4);
  doc.text(formatBRL(data.grandTotal), marginX + labelW + valW / 2, y + 4.4, {
    align: 'center',
  });

  doc.rect(marginX + labelW + valW, y, vencW, 6.4);
  doc.setFontSize(9);
  doc.text(
    `VENC.: ${data.dueText.toUpperCase()}`,
    marginX + labelW + valW + vencW / 2,
    y + 4.4,
    { align: 'center' }
  );
};

export const downloadMonthlyClosingPdf = (
  data: MonthlyClosingData,
  settings: SystemSettings
): void => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawMonthlyClosingPage(doc, data, settings);

  const safeName = data.company.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const [y, m] = data.monthStr.split('-');
  const periodSuffix =
    data.period === 'morning'
      ? '_Manha'
      : data.period === 'afternoon'
        ? '_Tarde'
        : '';
  doc.save(`Fechamento_${safeName}${periodSuffix}_${m}_${y}.pdf`);
};

export const downloadBatchMonthlyClosingPdf = (
  reports: MonthlyClosingData[],
  settings: SystemSettings,
  monthStr: string,
  period: MonthlyClosingPeriod = 'all'
): void => {
  if (reports.length === 0) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  reports.forEach((report, idx) => {
    if (idx > 0) doc.addPage('a4', 'portrait');
    drawMonthlyClosingPage(doc, report, settings);
  });
  const [y, m] = monthStr.split('-');
  const periodSuffix =
    period === 'morning' ? '_Manha' : period === 'afternoon' ? '_Tarde' : '';
  doc.save(`Fechamento_Mensal_Clientes${periodSuffix}_${m}_${y}.pdf`);
};
