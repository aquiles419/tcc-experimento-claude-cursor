/**
 * Arredonda para 2 casas, metade para cima, sem o erro binário de `Number#toFixed`
 * (por exemplo, 1.005 vira 1.01).
 */
export function roundMoney(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const [whole, fraction = ''] = Math.abs(value).toFixed(10).split('.');
  const frac = fraction.padEnd(3, '0');
  let cents = Number(whole) * 100 + Number(frac.slice(0, 2));

  if (Number(frac[2]) >= 5) {
    cents += 1;
  }

  return (sign * cents) / 100;
}
