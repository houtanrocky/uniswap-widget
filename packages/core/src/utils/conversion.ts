import { ethers } from 'ethers';

export function fromReadableAmount(amount: string | number, decimals: number) {
  return ethers.utils.parseUnits(amount.toString(), decimals);
}
