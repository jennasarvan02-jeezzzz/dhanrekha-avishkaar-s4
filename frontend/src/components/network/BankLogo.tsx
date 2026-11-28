import type { ReactNode } from 'react';

type BankBrand = {
  label: string;
  aliases: string[];
  ifsc?: string;
  plate?: string;
  mark: ReactNode;
};

function wordmark(text: string, color: string, fontSize = 10) {
  return (
    <text x="18" y="18.5" textAnchor="middle" dominantBaseline="central"
      fill={color} fontSize={fontSize} fontWeight="800" fontFamily="Arial, sans-serif">
      {text}
    </text>
  );
}

const banks = {
  SBI: {
    label: 'SBI', aliases: ['SBI', 'STATE BANK OF INDIA', 'STATE BANK'], ifsc: 'SBIN',
    mark: <path fill="#00A4DF" d="M16.6 31.9A14 14 0 1 1 19.4 31.9V22a4.2 4.2 0 1 0-2.8 0Z" />,
  },
  PNB: {
    label: 'PNB', aliases: ['PNB', 'PUNJAB NATIONAL'], ifsc: 'PUNB', plate: '#FFCE32',
    mark: <path fill="#9C1739" d="M7 6h22v4h-4v9a7 7 0 0 1-10.7 6v4h-4V15h4v5c0 2 1.5 3 3.2 3 1.9 0 3.5-1.4 3.5-3.6V10H7Z" />,
  },
  BOB: {
    label: 'Bank of Baroda', aliases: ['BOB', 'BANK OF BARODA', 'BARODA BANK', 'BARODA'], ifsc: 'BARB',
    mark: <path fill="#F35D22" d="M11 31V7h5v6c1.6-2.4 4-4 7.2-4 3.5 0 5.8 2.1 5.8 5.1 0 2.6-1.5 4.6-4.2 5.7 3 .7 5 2.4 5 5.2 0 3.9-3.6 6-8.4 6Zm5-13h3.5c2.3 0 4-1 4-2.8 0-1.5-1.1-2.2-2.7-2.2-2 0-3.7 1.9-4.8 5Zm0 9h4.7c2.6 0 3.8-.9 3.8-2.6 0-1.8-1.6-2.5-4-2.5H16ZM5 15h4v2H5Zm-1 5h5v2H4Zm1 5h4v2H5Z" />,
  },
  BOI: {
    label: 'Bank of India', aliases: ['BOI', 'BANK OF INDIA'], ifsc: 'BKID',
    mark: <>
      <path fill="#135192" d="m18 3 3.9 10.4L33 14l-8.6 7.2L27 32l-9-6.1L9 32l2.6-10.8L3 14l11.1-.6Z" />
      <path fill="#F28A24" d="M17 13h4v4l3 3-3 2v4h-4v-4l-3-2 3-3Z" />
    </>,
  },
  CANARA: {
    label: 'Canara Bank', aliases: ['CANARA'], ifsc: 'CNRB',
    mark: <>
      <path fill="#14A2DB" d="M4 30 15 5l12 22Z" />
      <path fill="#F9C235" d="m13 24 19-17-3 24Z" />
      <path fill="#1681AD" d="m13 24 8-7 6 10Z" />
    </>,
  },
  UNION: {
    label: 'Union Bank', aliases: ['UNION BANK OF INDIA', 'UNION BANK', 'UNION', 'UBI'], ifsc: 'UBIN',
    mark: <>
      <path fill="#E92236" d="M6 9h5v11a4 4 0 0 0 8 0V9h5v11a9 9 0 0 1-18 0Z" />
      <path fill="#0670BA" d="M16 9h5v11a4 4 0 0 0 8 0V9h5v11a9 9 0 0 1-18 0Z" />
      <path fill="#E92236" d="M19 9h5v11c0 3.1-1.6 5.9-4 7.5l-3-3.6a4 4 0 0 0 2-3.9Z" />
    </>,
  },
  INDIAN: {
    label: 'Indian Bank', aliases: ['INDIAN BANK', 'ALLAHABAD BANK'], ifsc: 'IDIB',
    mark: <path fill="#1269AE" d="M5 26h26v4H5Zm2-6h22v4H7Zm3-6h16v4H10Zm3-5h10v3H13Zm4-4h2v3h-2Z" />,
  },
  CENTRAL: {
    label: 'Central Bank of India', aliases: ['CENTRAL BANK OF INDIA', 'CENTRAL BANK', 'CBI'], ifsc: 'CBIN',
    mark: <>
      <path fill="#EA313B" d="M18 16C6 16 5 11 8 8s8-2 10 8Zm2 2c0-12 5-13 8-10s2 8-8 10Z" />
      <path fill="#1667AB" d="M18 20c12 0 13 5 10 8s-8 2-10-8Zm-2-2c0 12-5 13-8 10s-2-8 8-10Z" />
      <circle cx="18" cy="18" r="2" fill="#1667AB" />
    </>,
  },
  IOB: {
    label: 'IOB', aliases: ['IOB', 'INDIAN OVERSEAS'], ifsc: 'IOBA',
    mark: <>
      <path fill="#0870BB" d="M5 28h26l-4 4H9Zm11-2H7l9-15Zm2 0V5l10 21Z" />
      <path fill="#F5B72D" d="m28 4 1.2 3.8L33 9l-3.8 1.2L28 14l-1.2-3.8L23 9l3.8-1.2Z" />
    </>,
  },
  UCO: {
    label: 'UCO Bank', aliases: ['UCO', 'UNITED COMMERCIAL BANK'], ifsc: 'UCBA',
    mark: <>
      <path fill="#1754A2" d="m18 4 14 14-14 14L4 18Z" />
      <path fill="#F8CD39" d="m18 8 10 10-10 10L8 18Z" />
      <path fill="#1754A2" d="M12 15h3v5a3 3 0 0 0 6 0v-5h3v5a6 6 0 0 1-12 0Z" />
    </>,
  },
  MAHARASHTRA: {
    label: 'Bank of Maharashtra', aliases: ['BANK OF MAHARASHTRA', 'MAHARASHTRA BANK', 'BOM'], ifsc: 'MAHB', plate: '#143D75',
    mark: <path fill="#F9CD47" d="M18 4c4 5 5 9 0 13-5-4-4-8 0-13Zm-1 16h2v5h-2ZM6 20h24c-1 6-5 10-12 10S7 26 6 20Z" />,
  },
  PSB: {
    label: 'Punjab & Sind Bank', aliases: ['PUNJAB AND SIND', 'PUNJAB SIND', 'PSB'], ifsc: 'PSIB',
    mark: <>
      <path fill="#174587" d="M5 8h26v20H5Z" />
      <path fill="#FFD343" d="m18 10 3 6-3 8-3-8Zm-4 13c-4-1-6-5-5-9l3 1c-1 3 0 5 3 6Zm8 0-1-2c3-1 4-3 3-6l3-1c1 4-1 8-5 9Z" />
    </>,
  },
  HDFC: {
    label: 'HDFC Bank', aliases: ['HDFC'], ifsc: 'HDFC',
    mark: <>
      <path fill="#E12636" d="M5 5h11v4H9v7H5Zm15 0h11v11h-4V9h-7ZM5 20h4v7h7v4H5Zm22 0h4v11H20v-4h7Z" />
      <path fill="#14539C" d="M12 12h12v12H12Z" />
    </>,
  },
  ICICI: {
    label: 'ICICI Bank', aliases: ['ICICI'], ifsc: 'ICIC',
    mark: <>
      <ellipse cx="18" cy="18" rx="11.3" ry="15" transform="rotate(34 18 18)" fill="#B52C25" />
      <path fill="#EA7927" d="M9 26c4 2 10-1 15-7 4-5 6-9 4-12 4 4 3 11-2 18-5 7-13 9-17 1Z" />
      <circle cx="22" cy="10" r="2.5" fill="#FFF" />
      <path fill="#FFF" d="M19 15h5l-4 10h-5Z" />
    </>,
  },
  AXIS: {
    label: 'Axis Bank', aliases: ['AXIS'], ifsc: 'UTIB',
    mark: <path fill="#97144D" d="M18 5 5 30h6l9.8-18Zm4.4 10.8-3 5.8 4.2 8.4H31ZM16 26l-2 4h6l-2.1-4Z" />,
  },
  KOTAK: {
    label: 'Kotak Mahindra', aliases: ['KOTAK', 'KOTAK MAHINDRA'], ifsc: 'KKBK',
    mark: <>
      <circle cx="18" cy="18" r="12" fill="#164D92" />
      <path d="M10 13c6 0 10 10 16 10a5 5 0 0 0 0-10c-6 0-10 10-16 10a5 5 0 0 1 0-10Z"
        fill="none" stroke="#ED343D" strokeWidth="3.2" />
      <path fill="#FFF" d="M16.5 9h2.8v18h-2.8Z" />
    </>,
  },
  INDUSIND: {
    label: 'IndusInd Bank', aliases: ['INDUSIND', 'INDUS IND'], ifsc: 'INDB', plate: '#862635',
    mark: wordmark('IndusInd', '#FFF', 7.5),
  },
  YES: {
    label: 'YES Bank', aliases: ['YES BANK', 'YESBANK', 'YES'], ifsc: 'YESB',
    mark: <>
      <path fill="#124E91" d="M3 12h30v15H3Z" />
      {wordmark('YES', '#FFF', 11)}
      <path fill="#EC2637" d="m23 10 4 4 6-8-5 11-6-4Z" />
    </>,
  },
  IDFC: {
    label: 'IDFC FIRST Bank', aliases: ['IDFC', 'IDFC FIRST'], ifsc: 'IDFB', plate: '#9A1237',
    mark: <text x="18" y="16" textAnchor="middle" fill="#FFF" fontSize="8.5" fontWeight="800" fontFamily="Arial, sans-serif">
      IDFC<tspan x="18" dy="9">FIRST</tspan>
    </text>,
  },
  FEDERAL: {
    label: 'Federal Bank', aliases: ['FEDERAL BANK', 'FEDERAL'], ifsc: 'FDRL',
    mark: <path fill="#1A4A92" d="m6 8 25-3-2 6-18 3Zm3 9 18-3-2 6-13 2Zm3 8 10-2-3 8-5 1Z" />,
  },
  RBL: {
    label: 'RBL Bank', aliases: ['RBL', 'RATNAKAR'], ifsc: 'RATN', plate: '#15396B',
    mark: <>{wordmark('RBL', '#FFF', 12)}<path fill="#F05247" d="M7 25h22v2H7Z" /></>,
  },
  BANDHAN: {
    label: 'Bandhan Bank', aliases: ['BANDHAN'], ifsc: 'BDBL',
    mark: <>
      <path fill="#DB2337" d="M18 4c3 6 8 11 8 17a8 8 0 1 1-16 0c0-6 5-11 8-17Z" />
      <path fill="#FFF" d="M9 21c4 2 8 2 12-2 2-2 4-3 7-3v4c-2 0-4 1-6 3-5 4-10 4-14 2Z" />
    </>,
  },
  SOUTH_INDIAN: {
    label: 'South Indian Bank', aliases: ['SOUTH INDIAN', 'SIB'], ifsc: 'SIBL',
    mark: <>{wordmark('SIB', '#AB2433', 15)}<path fill="#AB2433" d="M6 26h24l-5 2H6Z" /></>,
  },
  KVB: {
    label: 'Karur Vysya Bank', aliases: ['KARUR VYSYA', 'KVB'], ifsc: 'KVBL', plate: '#077147',
    mark: <>{wordmark('KVB', '#FFF', 12)}<path fill="#FFD84B" d="M7 25h22v2H7Z" /></>,
  },
  CUB: {
    label: 'City Union Bank', aliases: ['CITY UNION BANK', 'CITY UNION', 'CUB'], ifsc: 'CIUB', plate: '#701E51',
    mark: <>{wordmark('CUB', '#FFF', 12)}<path fill="#FFD658" d="M8 25h20l-2 2H10Z" /></>,
  },
  KARNATAKA: {
    label: 'Karnataka Bank', aliases: ['KARNATAKA BANK', 'KARNATAKA'], ifsc: 'KARB',
    mark: <>
      <path fill="#A51F77" d="M7 7h22v22H7Z" />
      <path fill="#FFF" d="M12 11h4v7l6-7h5l-6 7 6 7h-5l-6-7v7h-4Z" />
    </>,
  },
  TMB: {
    label: 'Tamilnad Mercantile Bank', aliases: ['TAMILNAD MERCANTILE', 'TAMIL NAD MERCANTILE', 'TAMIL NADU MERCANTILE', 'TMB'], ifsc: 'TMBL',
    mark: <>{wordmark('TMB', '#174886', 12)}<path fill="#EE8C26" d="M6 24h24v2H6Z" /></>,
  },
  DCB: {
    label: 'DCB Bank', aliases: ['DCB', 'DEVELOPMENT CREDIT BANK'], ifsc: 'DCBL',
    mark: <>{wordmark('DCB', '#1260A2', 12)}<path fill="#5EAF45" d="m7 25 22-2v3L7 28Z" /></>,
  },
  JK: {
    label: 'J&K Bank', aliases: ['JAMMU AND KASHMIR', 'JAMMU KASHMIR', 'J AND K', 'JK BANK', 'JKB'], ifsc: 'JAKA',
    mark: <>
      <path fill="#086348" d="M5 7h26v15H5Z" />
      <path fill="#B51E38" d="M5 22h26v7H5Z" />
      <path fill="#FFF" d="m8 21 7-8 4 4 3-6 6 10Z" />
    </>,
  },
  CSB: {
    label: 'CSB Bank', aliases: ['CSB', 'CATHOLIC SYRIAN'], ifsc: 'CSBK',
    mark: <>{wordmark('CSB', '#065788', 13)}<path fill="#009BA1" d="M6 25h24v2H6Z" /></>,
  },
  DHANLAXMI: {
    label: 'Dhanlaxmi Bank', aliases: ['DHANLAXMI', 'DHANALAKSHMI', 'DHANALAXMI', 'DHANLAKSHMI'], ifsc: 'DLXB',
    mark: <>
      <path fill="#9B1B3F" d="M17 5a9 9 0 0 0 5 16c-2 6-7 10-14 10 3-2 4-5 4-8-5-3-6-10 5-18Z" />
      <path fill="#E58C2A" d="M24 5c7 5 8 13 3 20-2 3-5 4-9 5 5-4 8-8 8-13 0-3-1-6-2-12Z" />
    </>,
  },
  NAINITAL: {
    label: 'Nainital Bank', aliases: ['NAINITAL', 'NAINI TAL'], ifsc: 'NTBL',
    mark: <>
      <path fill="#1A528C" d="m4 22 9-12 4 5 5-9 10 16Z" />
      <path fill="#70A543" d="M4 26c6-6 10 0 15-2 5-2 8-2 13 0v4c-5-2-8-2-13 0s-9-3-15 2Z" />
    </>,
  },
  PAYTM: {
    label: 'Paytm Payments Bank', aliases: ['PAYTM'], ifsc: 'PYTM',
    mark: <text x="18" y="22" textAnchor="middle" fontSize="11" fontWeight="800" fontFamily="Arial, sans-serif">
      <tspan fill="#072D5C">pay</tspan><tspan fill="#0088BD">tm</tspan>
    </text>,
  },
  AIRTEL: {
    label: 'Airtel Payments Bank', aliases: ['AIRTEL'], ifsc: 'AIRP', plate: '#E4001B',
    mark: <path fill="#FFF" d="M27 7c-6-4-15 1-19 8-3 6 0 12 6 13 5 0 9-5 12-10l-3-1c-4 6-9 8-11 5-2-2 0-7 5-10 3-2 6-3 7-1 1 1 0 3-1 4 4 0 7-5 4-8Z" />,
  },
  JIO: {
    label: 'Jio Payments Bank', aliases: ['JIO'], ifsc: 'JIOP',
    mark: <><circle cx="18" cy="18" r="14" fill="#173DAD" />{wordmark('Jio', '#FFF', 13)}</>,
  },
  IPPB: {
    label: 'India Post Payments Bank', aliases: ['INDIA POST', 'IPPB'], ifsc: 'IPOS', plate: '#A41D3C',
    mark: <path fill="#FFCB42" d="M5 11c10 2 18 1 26-4-5 7-13 10-25 8Zm1 7c9 2 17 0 23-4-4 6-12 8-22 7Zm1 6c7 1 14 0 19-3-4 5-10 6-18 6Z" />,
  },
  AU: {
    label: 'AU Small Finance Bank', aliases: ['AU SMALL FINANCE', 'AU BANK', 'AU SFB', 'AU'], ifsc: 'AUBL', plate: '#582C80',
    mark: <text x="18" y="23.5" textAnchor="middle" fontSize="16" fontWeight="800" fontFamily="Arial, sans-serif">
      <tspan fill="#FFF">A</tspan><tspan fill="#FFAC51">U</tspan>
    </text>,
  },
  EQUITAS: {
    label: 'Equitas Small Finance Bank', aliases: ['EQUITAS'], ifsc: 'ESFB',
    mark: <>{wordmark('equitas', '#5B2877', 8.5)}<path fill="#EB7A35" d="M9 24h18v2H9Z" /></>,
  },
  UJJIVAN: {
    label: 'Ujjivan Small Finance Bank', aliases: ['UJJIVAN'], ifsc: 'UJVN',
    mark: <>
      <path fill="#EF7930" d="M17 8h2v5h-2Zm-8 4 1.5-1.5 3 4-1.5 1.5Zm14 2.5 3-4 1.5 1.5-3 4Z" />
      <path fill="#9A2142" d="M7 17h5v4a6 6 0 0 0 12 0v-4h5v4a11 11 0 0 1-22 0Z" />
      <circle cx="18" cy="18" r="3" fill="#EF7930" />
    </>,
  },
  JANA: {
    label: 'Jana Small Finance Bank', aliases: ['JANA'], ifsc: 'JSFB',
    mark: <>{wordmark('Jana', '#7A285B', 13)}<path fill="#E47336" d="m9 26 18-2v2l-18 2Z" /></>,
  },
  SURYODAY: {
    label: 'Suryoday Small Finance Bank', aliases: ['SURYODAY'], ifsc: 'SURY',
    mark: <>
      <path fill="#E96E30" d="M8 23a10 10 0 0 1 20 0ZM17 5h2v5h-2ZM6 10l4 4-1.5 1.5-4-4Zm24 0 1.5 1.5-4 4L26 14Z" />
      <path fill="#A63A38" d="M5 25h26v3H5Z" />
    </>,
  },
  KERALA_GRAMIN: {
    label: 'Kerala Gramin Bank', aliases: ['KERALA GRAMIN', 'KERALA GRAMEEN', 'KERALA RURAL BANK', 'KGB'], ifsc: 'KLGB',
    mark: <>
      <path fill="#08776D" d="M17 29v-9l-7 5-4-5 12-13 12 13-4 5-7-5v9Z" />
      <path fill="#D2862E" d="M7 30h22v2H7Z" />
    </>,
  },
  GRAMIN: {
    label: 'Gramin Bank', aliases: ['GRAMIN', 'GRAMEEN', 'GRAMINA', 'GRAMYA', 'REGIONAL RURAL BANK', 'RRB'],
    mark: <>
      <path fill="#F5B93D" d="M14 14a4 4 0 1 1 8 0Z" />
      <path fill="#24754E" d="M6 16c7 0 10 3 12 6 2-3 5-6 12-6v4c-5 0-9 4-10 9h-4C15 24 11 20 6 20Z" />
    </>,
  },
} satisfies Record<string, BankBrand>;

export type BankCode = keyof typeof banks | 'GENERIC';

const brands = (Object.entries(banks) as Array<[Exclude<BankCode, 'GENERIC'>, BankBrand]>);
const aliases = brands.flatMap(([code, brand]) =>
  brand.aliases.map(alias => ({ code, alias })),
).sort((a, b) => b.alias.length - a.alias.length);
const ifscCodes = new Map(brands.filter(([, bank]) => bank.ifsc).map(([code, bank]) => [bank.ifsc, code]));

function matchBankName(value: string) {
  const words = ` ${value.toUpperCase().replaceAll('&', ' AND ').replace(/[^A-Z0-9]+/g, ' ').trim()} `;
  return aliases.find(({ alias }) => words.includes(` ${alias} `))?.code;
}

export function detectBankCode(bankName?: string, accountId?: string): { code: BankCode; label: string } {
  const name = bankName?.trim() ?? '';
  const identifier = accountId?.toUpperCase() ?? '';
  const ifsc = /(?:^|[^A-Z0-9])([A-Z]{4})0(?=[A-Z0-9]{6}(?:[^A-Z0-9]|$))/.exec(`${name.toUpperCase()} ${identifier}`);
  const code = matchBankName(name) ?? ifscCodes.get(ifsc?.[1] ?? name.toUpperCase()) ?? matchBankName(identifier) ?? 'GENERIC';
  if (code === 'GRAMIN' || code === 'GENERIC') {
    return { code, label: name && !/^(unknown|bank)$/i.test(name) ? name : code === 'GRAMIN' ? banks.GRAMIN.label : 'Bank' };
  }
  return { code, label: banks[code].label };
}

function fallbackMonogram(label: string) {
  const words = label.match(/[\p{L}\p{N}]+/gu) ?? [];
  const initials = words.length > 1
    ? words.slice(0, 3).map(word => Array.from(word)[0]).join('')
    : Array.from(words[0] ?? '').slice(0, 3).join('');
  return wordmark(label === 'Bank' ? 'BK' : initials.toUpperCase() || 'BK', '#FFF');
}

export function BankLogo({
  bankName,
  accountId,
  className = 'size-8',
}: {
  bankName?: string;
  accountId?: string;
  className?: string;
}) {
  const { code, label } = detectBankCode(bankName, accountId);
  const brand: BankBrand | undefined = code === 'GENERIC' ? undefined : banks[code];

  return (
    <svg viewBox="0 0 36 36" className={`bank-logo ${className}`} aria-hidden="true" focusable="false">
      <rect width="36" height="36" rx="7" fill={brand && !brand.plate ? '#FFF' : '#262B3A'} />
      {brand?.plate && <rect x="2" y="2" width="32" height="32" rx="5" fill={brand.plate} />}
      {brand?.mark ?? fallbackMonogram(label)}
    </svg>
  );
}
