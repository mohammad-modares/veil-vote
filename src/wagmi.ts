// wagmi configuration — injected wallet only (MetaMask / OKX Wallet).
// No WalletConnect project ID is needed for the injected connector, so the
// app works without any API key. X Layer testnet (1952) is the voting chain;
// X Layer mainnet (196) is where the TapeOut pieces live.
import { http, createConfig } from 'wagmi';
import { injected } from 'wagmi/connectors';
import { xLayer, xLayerTestnet } from 'viem/chains';

export const wagmiConfig = createConfig({
  chains: [xLayerTestnet, xLayer],
  connectors: [injected()],
  transports: {
    [xLayerTestnet.id]: http('https://testrpc.xlayer.tech/terigon'),
    [xLayer.id]: http('https://rpc.xlayer.tech'),
  },
});
