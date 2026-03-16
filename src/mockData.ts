export type KLineDatum = [date: string, open: number, close: number, lowest: number, highest: number]

export type NewsCategory =
  | 'Market'
  | 'Policy'
  | 'Financial'
  | 'Product'
  | 'Management'

export type NewsEvent = {
  id: number
  date: string
  title: string
  sentiment: 'positive' | 'negative' | 'neutral'
  category: NewsCategory
  summary: string
  tags: string[]
  imageUrl?: string
}

export type SymbolKey = string

export type SymbolDataset = {
  symbol: SymbolKey
  name: string
  price: string
  delta: string
  overview: string
  sentimentScore: number
  klineData: KLineDatum[]
  newsEvents: NewsEvent[]
}

const nvdaKlineData: KLineDatum[] = [
  ['2026-02-15', 812, 818, 806, 824],
  ['2026-02-16', 818, 826, 813, 831],
  ['2026-02-17', 826, 822, 817, 834],
  ['2026-02-18', 822, 829, 819, 836],
  ['2026-02-19', 829, 834, 824, 842],
  ['2026-02-20', 834, 841, 830, 848],
  ['2026-02-21', 841, 838, 833, 846],
  ['2026-02-22', 838, 846, 835, 854],
  ['2026-02-23', 846, 853, 841, 860],
  ['2026-02-24', 853, 861, 848, 869],
  ['2026-02-25', 861, 857, 852, 868],
  ['2026-02-26', 857, 872, 854, 880],
  ['2026-02-27', 872, 886, 866, 893],
  ['2026-02-28', 886, 881, 876, 892],
  ['2026-03-01', 881, 895, 878, 903],
  ['2026-03-02', 895, 902, 889, 910],
  ['2026-03-03', 902, 914, 897, 920],
  ['2026-03-04', 914, 909, 904, 918],
  ['2026-03-05', 909, 898, 892, 915],
  ['2026-03-06', 898, 927, 894, 934],
  ['2026-03-07', 927, 934, 920, 940],
  ['2026-03-08', 934, 944, 928, 952],
  ['2026-03-09', 944, 939, 933, 949],
  ['2026-03-10', 939, 952, 935, 960],
  ['2026-03-11', 952, 961, 946, 968],
  ['2026-03-12', 961, 956, 950, 966],
  ['2026-03-13', 956, 972, 951, 979],
  ['2026-03-14', 972, 980, 966, 987],
  ['2026-03-15', 980, 976, 970, 985],
  ['2026-03-16', 976, 989, 972, 996],
]

const aaplKlineData: KLineDatum[] = [
  ['2026-02-15', 188, 190, 187, 191],
  ['2026-02-16', 190, 191, 188, 193],
  ['2026-02-17', 191, 189, 187, 192],
  ['2026-02-18', 189, 192, 188, 194],
  ['2026-02-19', 192, 194, 191, 196],
  ['2026-02-20', 194, 193, 191, 195],
  ['2026-02-21', 193, 195, 192, 197],
  ['2026-02-22', 195, 196, 194, 198],
  ['2026-02-23', 196, 197, 195, 199],
  ['2026-02-24', 197, 199, 196, 201],
  ['2026-02-25', 199, 198, 197, 200],
  ['2026-02-26', 198, 201, 197, 203],
  ['2026-02-27', 201, 203, 200, 205],
  ['2026-02-28', 203, 202, 200, 204],
  ['2026-03-01', 202, 204, 201, 206],
  ['2026-03-02', 204, 205, 203, 207],
  ['2026-03-03', 205, 206, 203, 208],
  ['2026-03-04', 206, 204, 202, 207],
  ['2026-03-05', 204, 201, 199, 205],
  ['2026-03-06', 201, 202, 198, 204],
  ['2026-03-07', 202, 204, 201, 206],
  ['2026-03-08', 204, 205, 202, 207],
  ['2026-03-09', 205, 203, 201, 206],
  ['2026-03-10', 203, 206, 202, 208],
  ['2026-03-11', 206, 208, 205, 210],
  ['2026-03-12', 208, 207, 205, 209],
  ['2026-03-13', 207, 209, 206, 211],
  ['2026-03-14', 209, 210, 207, 212],
  ['2026-03-15', 210, 208, 206, 211],
  ['2026-03-16', 208, 211, 207, 213],
]

export const mockDatabase: Record<SymbolKey, SymbolDataset> = {
  AAPL: {
    symbol: 'AAPL',
    name: 'Apple',
    price: '$211.00',
    delta: '+1.4%',
    overview:
      'Apple is trading in a steadier expansion regime, with product roadmap optimism offsetting periodic policy and valuation concerns.',
    sentimentScore: 68,
    klineData: aaplKlineData,
    newsEvents: [
      {
        id: 201,
        date: '2026-02-19',
        title: 'iPhone demand tracker improves in premium geographies',
        sentiment: 'positive',
        category: 'Market',
        summary:
          'Sell-through checks improved in higher-end channels, reinforcing confidence that the installed-base upgrade cycle is not fading as quickly as feared.',
        tags: ['Demand', 'Premium', 'Upgrade'],
      },
      {
        id: 202,
        date: '2026-02-27',
        title: 'Services margin preview lifts earnings confidence',
        sentiment: 'positive',
        category: 'Financial',
        summary:
          'Analysts leaned more constructive on the mix shift toward services, framing the upcoming quarter as more resilient even if hardware demand stays uneven.',
        tags: ['Services', 'Margins', 'Earnings'],
      },
      {
        id: 203,
        date: '2026-03-01',
        title: 'New regional policy proposal clouds app distribution outlook',
        sentiment: 'negative',
        category: 'Policy',
        summary:
          'A policy draft raised fresh uncertainty around platform rules and take-rates, creating a short-lived hesitation in the stock despite the broader uptrend.',
        tags: ['Regulation', 'App Store', 'Policy'],
      },
      {
        id: 204,
        date: '2026-03-06',
        title: 'On-device AI feature roadmap expands product narrative',
        sentiment: 'positive',
        category: 'Product',
        summary:
          'The next wave of on-device intelligence features gave investors a clearer reason to re-rate the ecosystem beyond the near-term hardware cycle.',
        tags: ['AI', 'Ecosystem', 'Roadmap'],
      },
      {
        id: 205,
        date: '2026-03-10',
        title: 'CFO commentary tempers near-term expense fears',
        sentiment: 'neutral',
        category: 'Management',
        summary:
          'Management struck a balanced tone on cost discipline and investment cadence, reducing some anxiety without triggering a full sentiment breakout.',
        tags: ['CFO', 'Discipline', 'Guidance'],
      },
      {
        id: 206,
        date: '2026-03-14',
        title: 'Street raises target after product mix assumptions improve',
        sentiment: 'positive',
        category: 'Financial',
        summary:
          'Target revisions followed stronger gross-margin assumptions, nudging the market toward a more constructive read on earnings power.',
        tags: ['Targets', 'Mix', 'Street'],
      },
    ],
  },
  NVDA: {
    symbol: 'NVDA',
    name: 'NVIDIA',
    price: '$989.00',
    delta: '+1.3%',
    overview:
      'NVIDIA remains in a narrative-led bullish regime where supply-chain confidence and partnership expansion outweigh intermittent regulatory fear pockets.',
    sentimentScore: 76,
    klineData: nvdaKlineData,
    newsEvents: [
      {
        id: 101,
        date: '2026-02-20',
        title: 'Cloud channel checks point to a faster AI server ramp',
        sentiment: 'positive',
        category: 'Market',
        summary:
          'Early supply-chain readthroughs suggest hyperscale demand is arriving ahead of plan, giving investors a cleaner growth narrative and lifting conviction into the breakout attempt.',
        tags: ['AI Demand', 'Cloud', 'Supply Chain'],
      },
      {
        id: 102,
        date: '2026-02-27',
        title: 'Packaging bottleneck eases as key supplier expands capacity',
        sentiment: 'positive',
        category: 'Product',
        summary:
          'The market interprets the capacity update as a reduction in execution risk, reinforcing the idea that strong demand can convert into reported revenue without a prolonged fulfillment drag.',
        tags: ['Capacity', 'Execution', 'Throughput'],
      },
      {
        id: 103,
        date: '2026-03-01',
        title: 'Major fund letter warns positioning is becoming crowded',
        sentiment: 'neutral',
        category: 'Market',
        summary:
          'Tone stays constructive, but the note reminds traders that momentum is now consensus. The result is a more cautious tape where upside remains intact yet more headline-sensitive.',
        tags: ['Crowding', 'Funds', 'Positioning'],
      },
      {
        id: 104,
        date: '2026-03-05',
        title: 'Regulatory headline sparks a short-lived risk-off pocket',
        sentiment: 'negative',
        category: 'Policy',
        summary:
          'An abrupt policy-related rumor interrupts the prior advance and triggers a fast intraday de-risking wave, especially among short-term momentum holders with stretched gains.',
        tags: ['Regulation', 'Risk-Off', 'Volatility'],
      },
      {
        id: 105,
        date: '2026-03-06',
        title: 'New enterprise partnership reframes the platform story',
        sentiment: 'positive',
        category: 'Product',
        summary:
          'The partnership headline broadens the narrative from pure hardware demand into ecosystem leadership, helping sentiment recover immediately after the prior session fear spike.',
        tags: ['Partnership', 'Platform', 'Narrative'],
      },
      {
        id: 106,
        date: '2026-03-10',
        title: 'Street preview says upcoming results may beat on margins',
        sentiment: 'positive',
        category: 'Financial',
        summary:
          'Analysts start leaning into operating leverage and mix improvement, shifting the debate from whether demand exists to how efficiently that demand can fall through to earnings.',
        tags: ['Margins', 'Earnings', 'Leverage'],
      },
      {
        id: 107,
        date: '2026-03-15',
        title: 'Leadership hire broadens investor confidence in software strategy',
        sentiment: 'neutral',
        category: 'Management',
        summary:
          'The appointment supports the longer-term software narrative and slightly widens the perceived moat, even if it does not change near-term numbers.',
        tags: ['Leadership', 'Software', 'Strategy'],
      },
    ],
  },
}

export const symbolOrder: SymbolKey[] = ['AAPL', 'NVDA', 'MSFT', 'AMZN', 'META', 'TSLA']

export const categoryOrder: Array<'All' | NewsCategory> = [
  'All',
  'Market',
  'Policy',
  'Financial',
  'Product',
  'Management',
]
