import {
  Briefcase, Laptop, Landmark, RotateCcw, CirclePlus, Utensils, ShoppingBasket, House, Zap, Bus, Fuel, ShoppingBag,
  Clapperboard, HeartPulse, GraduationCap, Repeat, ShieldCheck, Plane, Sparkles, Gift, CircleEllipsis, PawPrint, Circle,
  Shield, TreePalm, Bike, PiggyBank, Palette, Car, Smartphone, Book, Coffee, Music, Dumbbell, Baby, Wifi, Film,
  ArrowLeftRight, Wallet, CreditCard, Banknote, Building2, Target, Star, Coins, HandCoins, Receipt,
} from 'lucide-react';
import { cn } from '../../utils/cn.js';

/** Icon names stored in the database (kebab-case) mapped to Lucide components. */
export const ICONS = {
  briefcase: Briefcase, laptop: Laptop, landmark: Landmark, 'rotate-ccw': RotateCcw, 'plus-circle': CirclePlus,
  utensils: Utensils, 'shopping-basket': ShoppingBasket, home: House, zap: Zap, bus: Bus, fuel: Fuel,
  'shopping-bag': ShoppingBag, clapperboard: Clapperboard, 'heart-pulse': HeartPulse, 'graduation-cap': GraduationCap,
  repeat: Repeat, 'shield-check': ShieldCheck, plane: Plane, sparkles: Sparkles, gift: Gift, 'circle-ellipsis': CircleEllipsis,
  'paw-print': PawPrint, circle: Circle, shield: Shield, palmtree: TreePalm, bike: Bike, 'piggy-bank': PiggyBank,
  palette: Palette, car: Car, smartphone: Smartphone, book: Book, coffee: Coffee, music: Music, dumbbell: Dumbbell,
  baby: Baby, wifi: Wifi, film: Film, wallet: Wallet, 'credit-card': CreditCard, banknote: Banknote, building: Building2,
  target: Target, star: Star, coins: Coins, 'hand-coins': HandCoins, receipt: Receipt,
};
export const ICON_NAMES = Object.keys(ICONS);

export function CategoryIcon({ icon, color = '#64748B', size = 'md', className, transfer = false }) {
  const Icon = transfer ? ArrowLeftRight : ICONS[icon] ?? Circle;
  const dims = { sm: 'size-7 rounded-lg', md: 'size-9 rounded-xl', lg: 'size-11 rounded-xl' }[size];
  const iconDims = { sm: 'size-3.5', md: 'size-[18px]', lg: 'size-5' }[size];
  const c = transfer ? '#64748B' : color;
  return (
    <span className={cn('grid shrink-0 place-items-center', dims, className)} style={{ backgroundColor: `${c}1A`, color: c }}>
      <Icon className={iconDims} aria-hidden="true" />
    </span>
  );
}
