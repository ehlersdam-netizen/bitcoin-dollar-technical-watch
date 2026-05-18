export type TrendStatus = 'Bullish' | 'Bearish' | 'Neutral'
export type MomentumStatus = 'Overbought' | 'Oversold' | 'Neutral'
export type ExtensionStatus =
  | 'Stretched above trend'
  | 'Near trend'
  | 'Below trend'
  | 'Moderately extended'

export interface MarketInterpretation {
  trend: TrendStatus
  momentum: MomentumStatus
  extension: ExtensionStatus
  summary: string
}

export function calculateSma(values: number[], period: number) {
  if (values.length < period) {
    return null
  }

  const periodValues = values.slice(-period)
  const total = periodValues.reduce((sum, value) => sum + value, 0)

  return total / period
}

export function calculateRollingSma(values: number[], period: number) {
  return values.map((_, index) => calculateSma(values.slice(0, index + 1), period))
}

export function calculateDistanceFromSma(price: number, sma: number) {
  return ((price - sma) / sma) * 100
}

export function calculateRsi(values: number[], period: number) {
  if (values.length <= period) {
    return null
  }

  const periodValues = values.slice(-(period + 1))
  let gains = 0
  let losses = 0

  for (let index = 1; index < periodValues.length; index += 1) {
    const change = periodValues[index] - periodValues[index - 1]

    if (change > 0) {
      gains += change
    } else {
      losses += Math.abs(change)
    }
  }

  const averageGain = gains / period
  const averageLoss = losses / period

  if (averageLoss === 0) {
    return 100
  }

  const relativeStrength = averageGain / averageLoss

  return 100 - 100 / (1 + relativeStrength)
}

export function getTrendStatus(
  latestPrice: number,
  sma50: number,
  sma200: number,
): TrendStatus {
  if (latestPrice > sma200 && sma50 > sma200) {
    return 'Bullish'
  }

  if (latestPrice < sma200 && sma50 < sma200) {
    return 'Bearish'
  }

  return 'Neutral'
}

export function getMomentumStatus(rsi: number): MomentumStatus {
  if (rsi > 70) {
    return 'Overbought'
  }

  if (rsi < 30) {
    return 'Oversold'
  }

  return 'Neutral'
}

export function interpretMarket(
  latestPrice: number,
  sma50: number,
  sma200: number,
  rsi: number,
  distanceFromSma200: number,
  marketLabel = 'BTC',
): MarketInterpretation {
  const trend = getTrendStatus(latestPrice, sma50, sma200)
  const momentum = getMomentumStatus(rsi)
  const extension =
    distanceFromSma200 > 20
      ? 'Stretched above trend'
      : distanceFromSma200 >= -10 && distanceFromSma200 <= 10
        ? 'Near trend'
        : distanceFromSma200 < -10
          ? 'Below trend'
          : 'Moderately extended'
  const summary = `${marketLabel} is showing a ${trend.toLowerCase()} trend structure, ${momentum.toLowerCase()} momentum, and is ${extension.toLowerCase()} relative to the SMA200.`

  return {
    trend,
    momentum,
    extension,
    summary,
  }
}
