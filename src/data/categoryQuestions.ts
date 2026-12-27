import type { CategoryId } from '../types/marketplace';

export type ListingDetailKey =
  | 'brand'
  | 'brandModel'
  | 'brandType'
  | 'size'
  | 'fabric'
  | 'timesWorn'
  | 'defects'
  | 'purchaseAge'
  | 'warranty'
  | 'workingStatus'
  | 'accessories'
  | 'batteryHealth'
  | 'quantity'
  | 'usageLevel'
  | 'missingParts'
  | 'authorEdition'
  | 'subjectCourse'
  | 'markings'
  | 'coverCondition'
  | 'gears'
  | 'tyresBrakes'
  | 'dimensions';

export interface CategoryQuestion {
  key: ListingDetailKey;
  label: string;
  inputType: 'text' | 'select';
  placeholder?: string;
  options?: string[];
  required?: boolean;
}

export const CATEGORY_QUESTIONS: Record<CategoryId, CategoryQuestion[]> = {
  clothing: [
    {
      key: 'brand',
      label: 'Brand',
      inputType: 'text',
      placeholder: 'e.g., H&M, Zara, Roadster, Uniqlo',
    },
    {
      key: 'size',
      label: 'Size',
      inputType: 'select',
      required: true,
      options: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size'],
    },
    {
      key: 'fabric',
      label: 'Fabric / Material',
      inputType: 'text',
      placeholder: 'e.g., 100% cotton, denim, fleece',
    },
    {
      key: 'timesWorn',
      label: 'How many times worn?',
      inputType: 'select',
      required: true,
      options: ['Never worn (with tags)', 'Worn 1–2 times', 'Gently worn', 'Regularly worn'],
    },
    {
      key: 'defects',
      label: 'Any stains, tears, or fading?',
      inputType: 'text',
      placeholder: 'e.g., None, or slight fade near cuffs',
      required: true,
    },
  ],
  electronics: [
    {
      key: 'brandModel',
      label: 'Brand & Model',
      inputType: 'text',
      placeholder: 'e.g., Casio fx-991EX, Sony WH-1000XM4',
      required: true,
    },
    {
      key: 'purchaseAge',
      label: 'How old is it?',
      inputType: 'text',
      placeholder: 'e.g., 8 months old, bought Jan 2026',
      required: true,
    },
    {
      key: 'warranty',
      label: 'Warranty remaining?',
      inputType: 'select',
      required: true,
      options: ['No warranty', 'Under 3 months', '3–6 months', '6+ months'],
    },
    {
      key: 'workingStatus',
      label: 'Working condition',
      inputType: 'select',
      required: true,
      options: ['Works perfectly', 'Minor issue (explained in description)'],
    },
    {
      key: 'accessories',
      label: 'Accessories & bill included?',
      inputType: 'text',
      placeholder: 'e.g., Charger, cable, original box, bill',
      required: true,
    },
    {
      key: 'batteryHealth',
      label: 'Battery backup (if applicable)',
      inputType: 'text',
      placeholder: 'e.g., ~6 hours on full charge',
    },
  ],
  stationery: [
    {
      key: 'brand',
      label: 'Brand',
      inputType: 'text',
      placeholder: 'e.g., Omega, Staedtler, Classmate',
    },
    {
      key: 'quantity',
      label: 'Quantity / Pack count',
      inputType: 'text',
      placeholder: 'e.g., 1 complete drafter set, 3 notebooks',
      required: true,
    },
    {
      key: 'usageLevel',
      label: 'Used or unused?',
      inputType: 'select',
      required: true,
      options: ['Brand new / sealed', 'Slightly used', 'Half used'],
    },
    {
      key: 'missingParts',
      label: 'Any missing pieces or marks?',
      inputType: 'text',
      placeholder: 'e.g., All pieces intact, no cracks',
      required: true,
    },
  ],
  books: [
    {
      key: 'authorEdition',
      label: 'Author & Edition',
      inputType: 'text',
      placeholder: 'e.g., H.C. Verma, 2nd Edition',
      required: true,
    },
    {
      key: 'subjectCourse',
      label: 'Subject / Semester',
      inputType: 'text',
      placeholder: 'e.g., Engineering Physics, Sem 1',
      required: true,
    },
    {
      key: 'markings',
      label: 'Highlighting or notes inside?',
      inputType: 'select',
      required: true,
      options: ['Clean pages (no marks)', 'Light pencil notes', 'Highlighted & annotated'],
    },
    {
      key: 'coverCondition',
      label: 'Cover & binding condition',
      inputType: 'select',
      required: true,
      options: ['Intact & tight', 'Slightly bent corners', 'Tape/repair on spine'],
    },
  ],
  bicycles: [
    {
      key: 'brandModel',
      label: 'Brand & Model',
      inputType: 'text',
      placeholder: 'e.g., Hero Ranger, Firefox Bad Attitude',
      required: true,
    },
    {
      key: 'purchaseAge',
      label: 'How old is it?',
      inputType: 'text',
      placeholder: 'e.g., Used for 2 semesters',
      required: true,
    },
    {
      key: 'gears',
      label: 'Gears',
      inputType: 'select',
      required: true,
      options: ['Single-speed', '6–7 speed', '18–21 speed'],
    },
    {
      key: 'tyresBrakes',
      label: 'Tyres & brakes condition',
      inputType: 'text',
      placeholder: 'e.g., Brakes tuned last month, good tread',
      required: true,
    },
    {
      key: 'accessories',
      label: 'Extras included?',
      inputType: 'text',
      placeholder: 'e.g., Number lock, bell, basket, mudguards',
    },
  ],
  dorm: [
    {
      key: 'brandType',
      label: 'Item type / Brand',
      inputType: 'text',
      placeholder: 'e.g., Philips study lamp, Prestige kettle',
      required: true,
    },
    {
      key: 'dimensions',
      label: 'Size / capacity (optional)',
      inputType: 'text',
      placeholder: 'e.g., 1.5L, fits hostel desk corner',
    },
    {
      key: 'purchaseAge',
      label: 'How long used?',
      inputType: 'text',
      placeholder: 'e.g., 1 semester',
      required: true,
    },
    {
      key: 'workingStatus',
      label: 'Any damage or missing parts?',
      inputType: 'text',
      placeholder: 'e.g., Works fine, no scratches',
      required: true,
    },
  ],
};

export const DETAIL_LABELS: Record<ListingDetailKey, string> = {
  brand: 'Brand',
  brandModel: 'Brand & model',
  brandType: 'Item type / brand',
  size: 'Size',
  fabric: 'Fabric / material',
  timesWorn: 'Usage / times worn',
  defects: 'Stains, tears, or fading',
  purchaseAge: 'Age / how long used',
  warranty: 'Warranty remaining',
  workingStatus: 'Working condition',
  accessories: 'Included extras / accessories',
  batteryHealth: 'Battery backup',
  quantity: 'Quantity / pack count',
  usageLevel: 'Used or unused',
  missingParts: 'Missing pieces / marks',
  authorEdition: 'Author & edition',
  subjectCourse: 'Subject / semester',
  markings: 'Highlighting or notes',
  coverCondition: 'Cover & binding',
  gears: 'Gears',
  tyresBrakes: 'Tyres & brakes',
  dimensions: 'Size / capacity',
};

export const ALLOWED_DETAIL_KEYS = new Set<string>(Object.keys(DETAIL_LABELS));
