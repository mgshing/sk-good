import type { Shop } from '../lib/model';

interface Props {
  shops: Shop[];
  value: string;
  onChange: (id: string) => void;
}

export function ShopSelect({ shops, value, onChange }: Props) {
  return (
    <label className="shop-select">
      <span>店鋪</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {shops.map((shop) => (
          <option key={shop.id} value={shop.id}>
            {shop.id} {shop.code}
          </option>
        ))}
      </select>
    </label>
  );
}
