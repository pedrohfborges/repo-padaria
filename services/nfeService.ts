import { Company, Order, Product, ProductPriceUnit, SystemSettings } from '../types';
import { getProductGramsPerUnit, getSettingPriceUnit } from '../src/lib/pricing';

const escapeXml = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export interface NFeConsolidatedItem {
  productName: string;
  ncm: string;
  cfop: string;
  totalUnits: number;
  gramsPerUnit: number;
  totalKg: number;
  uCom: 'KG' | 'UN';
  qCom: number;
  vUnCom: number;
  total: number;
  unitPrice: number;
  kgPrice: number;
}

export interface NFeGenerationOptions {
  unitOverrides?: Record<string, ProductPriceUnit>;
  forceUnitMode?: 'client' | ProductPriceUnit;
  additionalInfo?: string;
  cfop?: string;
}

export const buildNFeItems = (
  client: Company,
  orders: Order[],
  products: Product[],
  options?: NFeGenerationOptions
): NFeConsolidatedItem[] => {
  const grouped = new Map<
    string,
    {
      productName: string;
      totalUnits: number;
      fallbackItemPrice: number;
      fallbackKgPrice: number;
    }
  >();

  orders.forEach((order) => {
    order.items.forEach((item) => {
      const existing = grouped.get(item.productName);
      if (existing) {
        existing.totalUnits += item.quantity;
        if (existing.fallbackItemPrice <= 0 && item.price > 0) {
          existing.fallbackItemPrice = item.price;
        }
        if (existing.fallbackKgPrice <= 0 && item.kgPrice && item.kgPrice > 0) {
          existing.fallbackKgPrice = item.kgPrice;
        }
      } else {
        grouped.set(item.productName, {
          productName: item.productName,
          totalUnits: item.quantity,
          fallbackItemPrice: item.price || 0,
          fallbackKgPrice: item.kgPrice || 0,
        });
      }
    });
  });

  return Array.from(grouped.values()).map((entry) => {
    const product = products.find((p) => p.name === entry.productName);
    const setting = product
      ? client.productSettings?.find((s) => s.productId === product.id)
      : undefined;

    const gramsPerUnit = getProductGramsPerUnit(product);
    const totalKg = (entry.totalUnits * gramsPerUnit) / 1000;
    const clientPriceUnit = getSettingPriceUnit(setting, product);

    // Resolve price per unit and price per kg consistently
    let unitPrice = 0;
    let kgPrice = 0;

    if (setting && setting.price > 0) {
      if (clientPriceUnit === 'KG') {
        kgPrice = setting.price;
        unitPrice = setting.price * (gramsPerUnit / 1000);
      } else {
        unitPrice = setting.price;
        kgPrice = gramsPerUnit > 0 ? setting.price / (gramsPerUnit / 1000) : setting.price;
      }
    } else if (entry.fallbackKgPrice > 0) {
      kgPrice = entry.fallbackKgPrice;
      unitPrice =
        entry.fallbackItemPrice > 0
          ? entry.fallbackItemPrice
          : entry.fallbackKgPrice * (gramsPerUnit / 1000);
    } else if (entry.fallbackItemPrice > 0) {
      if (clientPriceUnit === 'KG') {
        // Legacy order may have stored kgPrice directly in item.price
        kgPrice = entry.fallbackItemPrice;
        unitPrice = entry.fallbackItemPrice * (gramsPerUnit / 1000);
      } else {
        unitPrice = entry.fallbackItemPrice;
        kgPrice =
          gramsPerUnit > 0
            ? entry.fallbackItemPrice / (gramsPerUnit / 1000)
            : entry.fallbackItemPrice;
      }
    }

    const chosenPriceUnit: ProductPriceUnit =
      options?.unitOverrides?.[entry.productName] ||
      (options?.forceUnitMode && options.forceUnitMode !== 'client'
        ? options.forceUnitMode
        : clientPriceUnit);

    const isKg = chosenPriceUnit === 'KG';
    const uCom: 'KG' | 'UN' = isKg ? 'KG' : 'UN';
    const qCom = isKg ? totalKg : entry.totalUnits;
    const vUnCom = isKg ? kgPrice : unitPrice;
    const total = Number((qCom * vUnCom).toFixed(2));

    const resolvedCfop = (options?.cfop || '5102').replace(/\D/g, '') || '5102';

    return {
      productName: entry.productName,
      ncm: product?.ncm || '19059090',
      cfop: resolvedCfop,
      totalUnits: entry.totalUnits,
      gramsPerUnit,
      totalKg,
      uCom,
      qCom,
      vUnCom,
      total,
      unitPrice,
      kgPrice,
    };
  });
};

const UF_CODE_MAP: Record<string, string> = {
  RO: '11', AC: '12', AM: '13', RR: '14', PA: '15', AP: '16', TO: '17',
  MA: '21', PI: '22', CE: '23', RN: '24', PB: '25', PE: '26', AL: '27',
  SE: '28', BA: '29', MG: '31', ES: '32', RJ: '33', SP: '35', PR: '41',
  SC: '42', RS: '43', MS: '50', MT: '51', GO: '52', DF: '53',
};

export const generateNFeXML = (
  settings: SystemSettings,
  client: Company,
  orders: Order[],
  products: Product[],
  nfNumber: number,
  serie: number = 1,
  options?: NFeGenerationOptions
) => {
  const now = new Date();
  const dhEmi = now.toISOString().split('.')[0] + '-03:00';
  const emitUf = (settings.uf || 'MG').toUpperCase();
  const cUF = UF_CODE_MAP[emitUf] || '31';
  const cMunFG = '3106200';

  const cNF = Math.floor(Math.random() * 99999999)
    .toString()
    .padStart(8, '0');

  const items = buildNFeItems(client, orders, products, options);
  const vProd = items.reduce((sum, i) => sum + i.total, 0);

  const xmlItems = items
    .map((item, index) => {
      const product = products.find((p) => p.name === item.productName);
      const cProd =
        product?.id.replace(/\D/g, '').substring(0, 13).padStart(13, '0') ||
        (index + 1).toString().padStart(13, '0');
      const ncm = product?.ncm || '19059090';
      const cfop = item.cfop || (options?.cfop || '5102').replace(/\D/g, '') || '5102';
      const uCom = item.uCom;

      return `
    <det nItem="${index + 1}">
      <prod>
        <cProd>${cProd}</cProd>
        <cEAN>SEM GTIN</cEAN>
        <xProd>${escapeXml(item.productName.toUpperCase())}</xProd>
        <NCM>${ncm}</NCM>
        <CFOP>${cfop}</CFOP>
        <uCom>${uCom}</uCom>
        <qCom>${item.qCom.toFixed(4)}</qCom>
        <vUnCom>${item.vUnCom.toFixed(4)}</vUnCom>
        <vProd>${item.total.toFixed(2)}</vProd>
        <cEANTrib>SEM GTIN</cEANTrib>
        <uTrib>${uCom}</uTrib>
        <qTrib>${item.qCom.toFixed(4)}</qTrib>
        <vUnTrib>${item.vUnCom.toFixed(4)}</vUnTrib>
        <indTot>1</indTot>
      </prod>
      <imposto>
        <vTotTrib>0.00</vTotTrib>
        <ICMS>
          <ICMSSN102>
            <orig>0</orig>
            <CSOSN>102</CSOSN>
          </ICMSSN102>
        </ICMS>
        <PIS>
          <PISOutr>
            <CST>49</CST>
            <vBC>0.00</vBC>
            <pPIS>0.00</pPIS>
            <vPIS>0.00</vPIS>
          </PISOutr>
        </PIS>
        <COFINS>
          <COFINSOutr>
            <CST>49</CST>
            <vBC>0.00</vBC>
            <pCOFINS>0.0000</pCOFINS>
            <vCOFINS>0.00</vCOFINS>
          </COFINSOutr>
        </COFINS>
      </imposto>
    </det>`;
    })
    .join('');

  const aamm = now.toISOString().substring(2, 4) + now.toISOString().substring(5, 7);
  const cnpjEmit = settings.cnpj.replace(/\D/g, '').padStart(14, '0');
  const mod = '55';
  const serieStr = serie.toString().padStart(3, '0');
  const nNFStr = nfNumber.toString().padStart(9, '0');
  const tpEmis = '1';
  const cDV = '0';
  const idNFe = `NFe${cUF}${aamm}${cnpjEmit}${mod}${serieStr}${nNFStr}${tpEmis}${cNF}${cDV}`;

  const destDocTag =
    client.type === 'PF'
      ? `<CPF>${(client.cpf || '').replace(/\D/g, '')}</CPF>`
      : `<CNPJ>${(client.cnpj || '').replace(/\D/g, '')}</CNPJ>`;

  const clientIeDigits = (client.inscricaoEstadual || '').replace(/\D/g, '');
  const destIeTag = clientIeDigits ? `\n        <IE>${clientIeDigits}</IE>` : '';
  const clientFoneDigits = (client.phone || '').replace(/\D/g, '');
  const destFoneTag = clientFoneDigits ? `\n          <fone>${clientFoneDigits}</fone>` : '';

  const baseInfCpl =
    'DOCUMENTO EMITIDO POR ME OU EPP OPTANTE PELO SIMPLES NACIONAL. NAO GERA DIREITO A CREDITO FISCAL DE ICMS, ISS E IPI.';
  const trimmedExtra = options?.additionalInfo?.trim();
  const infCpl = trimmedExtra ? `${trimmedExtra} ${baseInfCpl}` : baseInfCpl;

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe xmlns="http://www.portalfiscal.inf.br/nfe">
    <infNFe Id="${idNFe}" versao="4.00">
      <ide>
        <cUF>${cUF}</cUF>
        <cNF>${cNF}</cNF>
        <natOp>Venda Dentro do Estado</natOp>
        <mod>${mod}</mod>
        <serie>${serie}</serie>
        <nNF>${nfNumber}</nNF>
        <dhEmi>${dhEmi}</dhEmi>
        <tpNF>1</tpNF>
        <idDest>1</idDest>
        <cMunFG>${cMunFG}</cMunFG>
        <tpImp>1</tpImp>
        <tpEmis>${tpEmis}</tpEmis>
        <cDV>${cDV}</cDV>
        <tpAmb>1</tpAmb>
        <finNFe>1</finNFe>
        <indFinal>1</indFinal>
        <indPres>0</indPres>
        <procEmi>0</procEmi>
        <verProc>AIS-Gestao-1.00</verProc>
      </ide>
      <emit>
        <CNPJ>${settings.cnpj.replace(/\D/g, '')}</CNPJ>
        <xNome>${escapeXml(settings.companyName.toUpperCase())}</xNome>
        <enderEmit>
          <xLgr>${escapeXml((settings.number ? settings.address : settings.address.split(',')[0]) || 'Rua Principal')}</xLgr>
          <nro>${escapeXml(settings.number || settings.address.split(',')[1]?.trim() || 'S/N')}</nro>
          <xBairro>${escapeXml(settings.bairro || 'Centro')}</xBairro>
          <cMun>${cMunFG}</cMun>
          <xMun>${escapeXml(settings.municipio || 'Belo Horizonte')}</xMun>
          <UF>${escapeXml(emitUf)}</UF>
          <CEP>${(settings.cep || '').replace(/\D/g, '') || '31310300'}</CEP>
          <cPais>1058</cPais>
          <fone>${settings.phone.replace(/\D/g, '')}</fone>
        </enderEmit>
        <IE>${(settings.ie || '').replace(/\D/g, '')}</IE>
        <CRT>${settings.crt || '1'}</CRT>
      </emit>
      <dest>
        ${destDocTag}
        <xNome>${escapeXml(client.name.toUpperCase())}</xNome>
        <enderDest>
          <xLgr>${escapeXml(client.address.split(',')[0] || 'Rua')}</xLgr>
          <nro>${escapeXml(client.number || 'S/N')}</nro>
          <xBairro>${escapeXml(client.bairro || 'Centro')}</xBairro>
          <cMun>${cMunFG}</cMun>
          <xMun>${escapeXml(client.municipio || 'Belo Horizonte')}</xMun>
          <UF>${escapeXml(client.uf || 'MG')}</UF>
          <CEP>${client.cep.replace(/\D/g, '')}</CEP>
          <cPais>1058</cPais>
          <xPais>BRASIL</xPais>${destFoneTag}
        </enderDest>
        <indIEDest>9</indIEDest>${destIeTag}
      </dest>
      ${xmlItems}
      <total>
        <ICMSTot>
          <vBC>0.00</vBC>
          <vICMS>0.00</vICMS>
          <vICMSDeson>0.00</vICMSDeson>
          <vFCPUFDest>0.00</vFCPUFDest>
          <vICMSUFDest>0.00</vICMSUFDest>
          <vICMSUFRemet>0.00</vICMSUFRemet>
          <vFCP>0.00</vFCP>
          <vBCST>0.00</vBCST>
          <vST>0.00</vST>
          <vFCPST>0.00</vFCPST>
          <vFCPSTRet>0.00</vFCPSTRet>
          <vProd>${vProd.toFixed(2)}</vProd>
          <vFrete>0.00</vFrete>
          <vSeg>0.00</vSeg>
          <vDesc>0.00</vDesc>
          <vII>0.00</vII>
          <vIPI>0.00</vIPI>
          <vIPIDevol>0.00</vIPIDevol>
          <vPIS>0.00</vPIS>
          <vCOFINS>0.00</vCOFINS>
          <vOutro>0.00</vOutro>
          <vNF>${vProd.toFixed(2)}</vNF>
          <vTotTrib>0.00</vTotTrib>
        </ICMSTot>
      </total>
      <transp>
        <modFrete>3</modFrete>
      </transp>
      <pag>
        <detPag>
          <indPag>1</indPag>
          <tPag>99</tPag>
          <xPag>BOLETO</xPag>
          <vPag>${vProd.toFixed(2)}</vPag>
        </detPag>
      </pag>
      <infAdic>
        <infCpl>${escapeXml(infCpl)}</infCpl>
      </infAdic>
    </infNFe>
  </NFe>
</nfeProc>`;

  return xml;
};
