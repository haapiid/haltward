// Robinhood Stock Tokens on Robinhood Chain. Every address below runs Robinhood's own token contract: they all
// share the beacon 0xe10b6f6b275de231345c20d14ab812db62151b00 (checked on chain, December 2026).
// Only stocks with a perp and a deep pool that trades every day are listed.
// One token is not always one share. See rates() in sources.js.
// The last RPC is Robinhood's own. Some internet providers block it, so it is not the first choice.
export const NETWORK = { id: 'robinhood', name: 'Robinhood Chain', explorer: 'https://robinhoodchain.blockscout.com',
  rpc: ['https://robinhood-rpc.publicnode.com', 'https://4663.rpc.thirdweb.com', 'https://rpc.mainnet.chain.robinhood.com'] };
export const STOCKS = [
  ['NVDA', 'NVIDIA', '0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC'],
  ['TSLA', 'Tesla', '0x322F0929c4625eD5bAd873c95208D54E1c003b2d'],
  ['AAPL', 'Apple', '0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9'],
  ['GOOGL', 'Alphabet', '0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3'],
  ['AMZN', 'Amazon', '0x12f190a9F9d7D37a250758b26824B97CE941bF54'],
  ['META', 'Meta', '0xc0D6457C16Cc70d6790Dd43521C899C87ce02f35'],
  ['SPCX', 'SpaceX', '0x4a0E65A3EcceC6dBe60AE065F2e7bb85Fae35eEa'],
  ['ANT', 'Anthropic', '0xbbB6c29bCc3a1028A2B54310DF73F4F7A3bcB373'],
  ['MSTR', 'Strategy', '0xec262a75e413fAfD0dF80480274532C79D42da09'],
  ['CRCL', 'Circle', '0xdF0992E440dD0be65BD8439b609d6D4366bf1CB5'],
  ['COIN', 'Coinbase', '0x6330D8C3178a418788dF01a47479c0ce7CCF450b'],
  ['AMD', 'AMD', '0x86923f96303D656E4aa86D9d42D1e57ad2023fdC'],
  ['MU', 'Micron', '0xfF080c8ce2E5feadaCa0Da81314Ae59D232d4afD'],
].map(([symbol, name, token]) => ({ symbol, name, token }));
