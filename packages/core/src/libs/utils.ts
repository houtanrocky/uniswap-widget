import { Token, TradeType } from '@uniswap/sdk-core'
import type { Trade } from '@uniswap/v3-sdk'
import { ethers, type BigNumberish } from 'ethers'
export { fromReadableAmount } from '../utils/conversion'

export function toReadableAmount(rawAmount: BigNumberish, decimals: number): string {
  return ethers.utils.formatUnits(rawAmount, decimals)
}

export function displayTrade(trade: Trade<Token, Token, TradeType>): string {
  return `${trade.inputAmount.toExact()} ${
    trade.inputAmount.currency.symbol
  } for ${trade.outputAmount.toExact()} ${trade.outputAmount.currency.symbol}`
}
