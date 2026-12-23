// Every external fact is one record: state = 'stated' | 'absent' | 'unconfirmed'.
// Only 'stated' renders live. To announce the contract: set ca.state to 'stated' and ca.value to the address.
module.exports = {
  name: { state: 'stated', value: 'Harrier' },
  domain: { state: 'stated', value: 'harrier.live' },
  chain: { state: 'stated', value: 'Solana mainnet' },
  rpc: { state: 'stated', url: 'https://solana-rpc.publicnode.com' },
  ca: { state: 'absent', value: null },
  x: { state: 'absent', url: null },
  github: { state: 'absent', url: null },
  marketSource: {
    state: 'stated',
    boosts: 'https://api.dexscreener.com/token-boosts/top/v1',
    tokens: 'https://api.dexscreener.com/tokens/v1/solana/',
    pairs: 'https://api.dexscreener.com/latest/dex/tokens/',
    pump: 'https://frontend-api.pump.fun/coins/'
  },
  venues: [
    { state: 'unconfirmed', value: 'Pump.fun', kind: 'launchpad' },
    { state: 'unconfirmed', value: 'PumpSwap', kind: 'pool' },
    { state: 'unconfirmed', value: 'Raydium', kind: 'pool' },
    { state: 'unconfirmed', value: 'Meteora', kind: 'pool' },
    { state: 'unconfirmed', value: 'Jupiter routing', kind: 'aggregator' }
  ]
};
