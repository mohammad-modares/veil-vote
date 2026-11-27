# Deploying VeilVote.sol to X Layer testnet (1952)

The agent cannot deploy this contract — it has no wallet access, ever.
Deploy it yourself in ~10 minutes with Remix + MetaMask. No code changes needed.

## 1. Get testnet OKB (gas)

1. Open https://web3.okx.com/xlayer/faucet
2. Connect your wallet (or paste your address) and claim **0.2 testnet OKB**.
   Limit: 1 claim per day. That is plenty for deploying this contract and
   voting a few times.

## 2. Add X Layer testnet to MetaMask

Network name: **X Layer testnet**
Chain ID: **1952** (0x7A0)
RPC URL: **https://testrpc.xlayer.tech/terigon**
Currency symbol: **OKB**
Block explorer: **https://www.okx.com/web3/explorer/xlayer-test**

(MetaMask → Networks → Add network → Add a network manually.)

## 3. Deploy with Remix

1. Open https://remix.ethereum.org/
2. Create a new file `VeilVote.sol` and paste in `contracts/VeilVote.sol`.
3. In the **Solidity Compiler** tab: compiler `0.8.20` (or newer 0.8.x),
   click **Compile VeilVote.sol**. It must compile with no errors.
4. In **Deploy & Run Transactions**:
   - Environment: **Injected Provider — MetaMask**
   - Make sure MetaMask is on **X Layer testnet (1952)** and the account
     holds testnet OKB.
   - Contract: **VeilVote**
   - Click **Deploy** and confirm in MetaMask.
5. Copy the deployed contract address from Remix (or from the explorer).

## 4. Point the app at the contract

1. In the app folder, copy `.env.example` to `.env` and set:
   ```
   VITE_VEILVOTE_CONTRACT=0xYourDeployedAddress
   ```
2. Restart `npm run dev` (or rebuild for production). The banner switches
   from **Demo mode** to **Live mode** and polls/votes go on-chain.

## 5. Verify (optional, recommended)

On the explorer (https://www.okx.com/web3/explorer/xlayer-test), open the
contract address → **Contract** → **Verify & Publish**, paste the source and
the compiler version. A verified contract lets judges read the code on-chain.

## Mainnet note

The same contract deploys unchanged to X Layer mainnet (chain 196, RPC
https://rpc.xlayer.tech, gas token OKB). The hackathon page does not specify
mainnet vs testnet; testnet is used for the demo so no real funds are needed.
