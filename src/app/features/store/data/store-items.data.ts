import { StoreCategory, StoreItem } from '../models/store-item.model';

// Placeholder store items until the shop can sell (SLHD-50).
//
// Pixel art, one letter per pixel, `.` clear:
// K outline  W white  R red  D denim  A steel  H wood  G gold  Y yellow  B dark brown  C charcoal
// Colours come from the --sprite-* tokens (see store-item-card.scss), so they match in every theme.
export const STORE_PALETTE = 'KWRDAHGYBC';

export const STORE_CATEGORY_LABELS: Record<StoreCategory, string> = {
  swag: 'Swag',
  perk: 'Perk',
};

const CAP = [
  '................',
  '......KGGK......',
  '.....KDDDDK.....',
  '....KDDDDDDK....',
  '...KDWDDDDDDK...',
  '..KDWDDGGDDDDK..',
  '..KDDDGGGGDDDK..',
  '.KDDDDGGGGDDDDK.',
  '.KDDDDDGGDDDDDK.',
  '.KDDDDDDDDDDDDK.',
  '.KKKKKKKKKKKKKK.',
  'KDDDDDDDDDDDDDDK',
  'KDDDDDDDDDDDDDDK',
  '.KKKKKKKKKKKKKK.',
  '................',
  '................',
];

const T_SHIRT = [
  '................',
  '....KKK..KKK....',
  '..KKCCCKKCCCKK..',
  '.KCCCCCCCCCCCCK.',
  'KCCCCCCCCCCCCCCK',
  'KCCCCCCCCCCCCCCK',
  'KKKKCCCCCCCCKKKK',
  '...KCCCCCCCCK...',
  '...KCCCCCCCCK...',
  '...KCCCCCCCCK...',
  '...KCCCCCCCCK...',
  '...KCCCCCCCCK...',
  '...KCCCCCCCCK...',
  '...KKKKKKKKKK...',
  '................',
  '................',
];

const WATER_BOTTLE = [
  '......KKKK......',
  '.....KDDDDK.....',
  '.....KDDDDK.....',
  '.....KKKKKK.....',
  '......KAAK......',
  '.....KAAAAK.....',
  '....KAWAAAAK....',
  '....KAWAAAAK....',
  '....KDDDDDDK....',
  '....KDWWWWDK....',
  '....KDDDDDDK....',
  '....KAWAAAAK....',
  '....KAWAAAAK....',
  '....KAAAAAAK....',
  '.....KKKKKK.....',
  '................',
];

const MUG = [
  '................',
  '................',
  '...KKKKKKKKK....',
  '...KBBBBBBBK....',
  '...KWWWWWWWKKK..',
  '...KWWWWWWWK.K..',
  '...KWRRWRRWK.K..',
  '...KWRRRRRWK.K..',
  '...KWWRRRWWK.K..',
  '...KWWWRWWWK.K..',
  '...KWWWWWWWKKK..',
  '...KWWWWWWWK....',
  '....KKKKKKK.....',
  '................',
  '................',
  '................',
];

const HOODIE = [
  '.....KKKKKK.....',
  '....KDDDDDDK....',
  '...KDDKKKKDDK...',
  '..KKDKBBBBKDKK..',
  '.KDDDKKKKKKDDDK.',
  'KDDDDDWDDWDDDDDK',
  'KDDDDDWDDWDDDDDK',
  'KDDKDDDDDDDDKDDK',
  'KDDKDDDDDDDDKDDK',
  'KDDKDKKKKKKDKDDK',
  'KDDKDKDDDDKDKDDK',
  'KWWKDKDDDDKDKWWK',
  'KKKKWWWWWWWWKKKK',
  '...KKKKKKKKKK...',
  '................',
  '................',
];

const DAYS_LEAVE = [
  '................',
  '....KK....KK....',
  '..KKKAKKKKAKKK..',
  '..KRRRRRRRRRRK..',
  '..KRRRRRRRRRRK..',
  '..KKKKKKKKKKKK..',
  '..KWWWWWWWWWWK..',
  '..KWWWWKKWWWWK..',
  '..KWWWKKKWWWWK..',
  '..KWWWWKKWWWWK..',
  '..KWWWWKKWWWWK..',
  '..KWWWWKKWWWWK..',
  '..KWWWKKKKWWWK..',
  '..KWWWWWWWWWWK..',
  '..KKKKKKKKKKKK..',
  '................',
];

const FREE_COFFEE = [
  '......A..A......',
  '.......A..A.....',
  '......A..A......',
  '....KKKKKKKK....',
  '...KAAAAAAAAK...',
  '..KKKKKKKKKKKK..',
  '...KWWWWWWWWK...',
  '...KWWWWWWWWK...',
  '....KHHHHHHK....',
  '....KHHWWHHK....',
  '....KHHHHHHK....',
  '....KWWWWWWK....',
  '.....KWWWWK.....',
  '.....KKKKKK.....',
  '................',
  '................',
];

const TEAM_PIZZA = [
  '................',
  '.KKKKKKKKKKKKKK.',
  'KHHHHHHHHHHHHHHK',
  'KHHHHHHHHHHHHHHK',
  '.KYYYYYYYYYYYYK.',
  '.KYYRRYYYYYYYYK.',
  '..KYRRYYYYRRYK..',
  '..KYYYYYYYRRYK..',
  '...KYYYRRYYYK...',
  '...KYYYRRYYYK...',
  '....KYYYYYYK....',
  '.....KYYYYK.....',
  '......KYYK......',
  '.......KK.......',
  '................',
  '................',
];

export const STORE_ITEMS: StoreItem[] = [
  {
    id: 'cap',
    name: 'Appstrax cap',
    description: 'Embroidered logo and an adjustable strap.',
    category: 'swag',
    price: 400,
    sprite: CAP,
  },
  {
    id: 't-shirt',
    name: 'Appstrax T-shirt',
    description: 'Charcoal T-shirt with Appstrax branding.',
    category: 'swag',
    price: 600,
    sprite: T_SHIRT,
  },
  {
    id: 'water-bottle',
    name: 'Appstrax water bottle',
    description: 'Steel bottle that keeps drinks cold all day.',
    category: 'swag',
    price: 350,
    sprite: WATER_BOTTLE,
  },
  {
    id: 'mug',
    name: 'Appstrax mug',
    description: 'A desk mug for long debugging sessions.',
    category: 'swag',
    price: 250,
    sprite: MUG,
  },
  {
    id: 'hoodie',
    name: 'Appstrax hoodie',
    description: 'Heavyweight hoodie for cold office mornings.',
    category: 'swag',
    price: 1200,
    sprite: HOODIE,
  },
  {
    id: 'days-leave',
    name: "Day's leave",
    description: 'One extra day of paid leave on top of your allowance.',
    category: 'perk',
    price: 2500,
    sprite: DAYS_LEAVE,
  },
  {
    id: 'free-coffee',
    name: 'Free coffee',
    description: 'Your next coffee from the café is on us.',
    category: 'perk',
    price: 100,
    sprite: FREE_COFFEE,
  },
  {
    id: 'team-pizza',
    name: 'Pizza for the team',
    description: 'Lunch for your team to celebrate a finished rung.',
    category: 'perk',
    price: 1500,
    sprite: TEAM_PIZZA,
  },
];
