import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useAccount,
  useBalance,
  useChainId,
  useDisconnect,
  useReadContract,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import { parseUnits } from "viem";
import { Check, Copy, ExternalLink, Network, Receipt, Shield, Wallet } from "lucide-react";
import { AppWorkspaceShell } from "@/components/layout/AppWorkspaceShell";
import { Button, MetricTile, Panel, StatusBadge } from "@/components/ui/Primitives";
import { WalletAuthControl } from "@/features/wallet/WalletAuthControl";
import {
  ERC20_BALANCE_ABI,
  USDG_MAINNET_ADDRESS,
  robinhoodChainMainnet,
  robinhoodChainTestnet,
} from "@/lib/chains";
import { apiFetch } from "@/lib/api";
import { formatUsdgMinor, formatUtcShort, truncateAddress } from "@/lib/format";
import { useWorkspaceStore } from "@/lib/store";

export function WalletPage() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChain } = useSwitchChain();
  const { disconnect } = useDisconnect();
  const { writeContractAsync } = useWriteContract();
  const queryClient = useQueryClient();

  const { sessionToken, clearSession } = useWorkspaceStore();
  const [copied, setCopied] = useState(false);

  /* Quote + Payment Verification State */
  const [quoteTierOp, setQuoteTierOp] = useState<"backtest" | "optimize" | "simulate">(
    "optimize"
  );
  const [activeQuote, setActiveQuote] = useState<{
    id: string;
    priceMinorUnits: number;
    expiresAt: string;
  } | null>(null);
  const [treasuryAddress, setTreasuryAddress] = useState<string>("");
  const [txHashInput, setTxHashInput] = useState("");
  const [payStatus, setPayStatus] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  const ethBalance = useBalance({
    address,
    chainId,
    query: { enabled: Boolean(address) },
  });

  const usdgMainnetBalance = useReadContract({
    address: USDG_MAINNET_ADDRESS,
    abi: ERC20_BALANCE_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    chainId: robinhoodChainMainnet.id,
    query: { enabled: Boolean(address) },
  });

  const paymentsQuery = useQuery({
    queryKey: ["wallet-payments", sessionToken],
    queryFn: () =>
      apiFetch<{
        payments: Array<{
          id: string;
          quoteId: string;
          chainId: number;
          transactionHash: string;
          amountMinorUnits: number;
          status: string;
          confirmedAt: string | null;
          createdAt: string;
        }>;
      }>("/api/v1/payments"),
    enabled: Boolean(sessionToken),
  });

  const agentsUsageQuery = useQuery({
    queryKey: ["wallet-usage", sessionToken],
    queryFn: () =>
      apiFetch<{
        usage: Array<{
          id: string;
          operation: string;
          provider: string;
          billedAmountMinorUnits: number;
          createdAt: string;
        }>;
      }>("/api/v1/agents"),
    enabled: Boolean(sessionToken),
  });

  const explorerBase =
    chainId === robinhoodChainMainnet.id
      ? "https://robinhoodchain.blockscout.com"
      : "https://explorer.testnet.chain.robinhood.com";

  function handleCopyAddress() {
    if (!address) return;
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleGenerateQuote() {
    setPayError(null);
    setPayStatus(null);
    try {
      const res = await apiFetch<{
        quote: {
          id: string;
          priceMinorUnits: number;
          expiresAt: string;
          recipientAddress?: string;
        };
      }>("/api/v1/compute/quote", {
        method: "POST",
        body: JSON.stringify({
          operation: quoteTierOp,
          input: {
            symbol: "BTC/USD",
            maxEvaluations: quoteTierOp === "optimize" ? 120 : undefined,
            numPaths: quoteTierOp === "simulate" ? 5000 : undefined,
          },
        }),
      });
      setActiveQuote(res.quote);
      if (res.quote.recipientAddress) {
        setTreasuryAddress(res.quote.recipientAddress);
      }
      setPayStatus(
        `Created expiring quote ${res.quote.id.slice(0, 8)} for ${formatUsdgMinor(
          res.quote.priceMinorUnits
        )}.`
      );
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Failed to create quote.");
    }
  }

  async function handleSendUsdgPayment() {
    if (!activeQuote || !treasuryAddress) {
      setPayError("Configure TREASURY_WALLET_ADDRESS and create an active quote first.");
      return;
    }
    setPayError(null);
    try {
      const txHash = await writeContractAsync({
        address: USDG_MAINNET_ADDRESS,
        abi: ERC20_BALANCE_ABI,
        functionName: "transfer",
        args: [
          treasuryAddress as `0x${string}`,
          parseUnits((activeQuote.priceMinorUnits / 1_000_000).toFixed(6), 6),
        ],
      });
      setTxHashInput(txHash);
      setPayStatus(`Submitted transaction ${txHash}. Click Verify Receipt once confirmed.`);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Wallet transaction rejected.");
    }
  }

  async function handleVerifyReceipt() {
    if (!activeQuote || !txHashInput.trim()) return;
    setPayError(null);
    try {
      const res = await apiFetch<{ payment: { id: string; status: string } }>(
        "/api/v1/payments/verify",
        {
          method: "POST",
          body: JSON.stringify({
            quoteId: activeQuote.id,
            transactionHash: txHashInput.trim(),
            chainId,
          }),
        }
      );
      setPayStatus(`Verified payment receipt ${res.payment.id} (${res.payment.status}).`);
      await queryClient.invalidateQueries({ queryKey: ["wallet-payments"] });
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Onchain verification failed.");
    }
  }

  const usdgFormatted =
    typeof usdgMainnetBalance.data === "bigint"
      ? `${(Number(usdgMainnetBalance.data) / 1_000_000).toFixed(2)} USDG`
      : "0.00 USDG";

  const totalComputeSpendMinor = (agentsUsageQuery.data?.usage ?? []).reduce(
    (s, u) => s + u.billedAmountMinorUnits,
    0
  );

  return (
    <AppWorkspaceShell
      title="Wallet & Onchain Payments"
      subtitle="Non-custodial EVM authentication and Robinhood Chain USDG per-job settlement"
    >
      <div className="space-y-6">
        {!isConnected ? (
          <Panel title="Connect Non-Custodial Wallet">
            <div className="py-8 flex flex-col items-center text-center gap-4">
              <Wallet className="w-8 h-8 text-[#2449F5]" />
              <div className="space-y-1 max-w-md">
                <div className="text-sm font-semibold">No EVM wallet connected</div>
                <p className="text-xs text-[#657187]">
                  Connect MetaMask, Rabby, or any WalletConnect-compatible wallet. Girnt never requests private keys, seed phrases, or open-ended token custody.
                </p>
              </div>
              <WalletAuthControl />
            </div>
          </Panel>
        ) : (
          <>
            {/* Balances & Network Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <MetricTile
                label="Connected Address"
                value={truncateAddress(address || "")}
                subValue={sessionToken ? "SIWE Signature Verified" : "Signature Required"}
                tone={sessionToken ? "positive" : "cobalt"}
              />
              <MetricTile
                label="Active Network"
                value={
                  chainId === robinhoodChainMainnet.id
                    ? "Robinhood Chain (4663)"
                    : chainId === robinhoodChainTestnet.id
                      ? "Robinhood Testnet (46630)"
                      : `Chain ID ${chainId}`
                }
                subValue="Primary settlement layer"
              />
              <MetricTile
                label="Native ETH Gas Balance"
                value={
                  ethBalance.data
                    ? `${(Number(ethBalance.data.value) / 10 ** ethBalance.data.decimals).toFixed(4)} ${ethBalance.data.symbol}`
                    : "0.0000 ETH"
                }
                subValue="Network gas balance"
              />
              <MetricTile
                label="USDG Balance (Mainnet)"
                value={usdgFormatted}
                subValue={`24h/Total Billed: ${formatUsdgMinor(totalComputeSpendMinor)}`}
                tone="cobalt"
              />
            </div>

            {/* Controls Bar */}
            <Panel title="Wallet & Network Controls">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={handleCopyAddress}>
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? "Copied Address" : "Copy Address"}</span>
                  </Button>
                  <a
                    href={`${explorerBase}/address/${address}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-8 px-3 border border-[#E4E9F2] rounded-[3px] font-mono hover:border-[#2449F5]"
                  >
                    <span>Blockscout Explorer</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => switchChain({ chainId: robinhoodChainTestnet.id })}
                  >
                    <Network className="w-3.5 h-3.5" />
                    <span>Switch to Testnet (46630)</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => switchChain({ chainId: robinhoodChainMainnet.id })}
                  >
                    <Network className="w-3.5 h-3.5" />
                    <span>Switch to Mainnet (4663)</span>
                  </Button>
                </div>

                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    clearSession();
                    disconnect();
                  }}
                >
                  Disconnect Wallet
                </Button>
              </div>
            </Panel>

            {/* Quote-Bound Payment Workflow */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Panel
                title="Pay-Per-Computation Quote Verifier"
                subtitle="Quotes bind exact workload SHA-256 hashes to integer minor-unit USDG amounts"
                rightSlot={<StatusBadge label="MAINNET GUARDED" tone="cobalt" />}
              >
                <div className="space-y-3 text-xs">
                  <div className="flex items-center gap-2">
                    <select
                      value={quoteTierOp}
                      onChange={(e) =>
                        setQuoteTierOp(
                          e.target.value as "backtest" | "optimize" | "simulate"
                        )
                      }
                      className="h-8 px-2.5 border border-[#E4E9F2] bg-white rounded-[3px] font-mono"
                    >
                      <option value="backtest">Standard Compute (Backtest · 0.49 USDG)</option>
                      <option value="optimize">
                        Advanced Compute (Optimization · 1.99 USDG)
                      </option>
                      <option value="simulate">
                        Deep Compute (5k Simulation · 4.99 USDG)
                      </option>
                    </select>
                    <Button variant="primary" size="sm" onClick={handleGenerateQuote}>
                      <Receipt className="w-3.5 h-3.5" />
                      <span>Create Quote</span>
                    </Button>
                  </div>

                  {activeQuote && (
                    <div className="p-3 bg-[#F5F7FC] border border-[#E4E9F2] rounded-[3px] font-mono space-y-2">
                      <div>Quote ID: {activeQuote.id}</div>
                      <div>Amount: {formatUsdgMinor(activeQuote.priceMinorUnits)}</div>
                      <div>Expires: {formatUtcShort(activeQuote.expiresAt)}</div>
                      <div className="pt-2 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={txHashInput}
                          onChange={(e) => setTxHashInput(e.target.value)}
                          placeholder="0x... Robinhood Chain transaction hash"
                          className="flex-1 h-8 px-2.5 bg-white border border-[#E4E9F2] rounded-[2px]"
                        />
                        <Button variant="secondary" size="sm" onClick={handleSendUsdgPayment}>
                          Pay USDG
                        </Button>
                        <Button variant="primary" size="sm" onClick={handleVerifyReceipt}>
                          Verify Receipt
                        </Button>
                      </div>
                    </div>
                  )}

                  {payStatus && (
                    <div className="p-2.5 bg-[#16A34A]/10 border border-[#16A34A]/30 rounded-[3px] text-[#10172B]">
                      {payStatus}
                    </div>
                  )}
                  {payError && (
                    <div className="p-2.5 bg-[#DC2626]/10 border border-[#DC2626]/30 rounded-[3px] text-[#DC2626]">
                      {payError}
                    </div>
                  )}

                  <p className="text-[11px] text-[#657187] flex items-start gap-1.5">
                    <Shield className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#2449F5]" />
                    <span>
                      Mainnet payments remain disabled by default until MAINNET_PAYMENTS_ENABLED is explicitly enabled after contract and treasury verification.
                    </span>
                  </p>
                </div>
              </Panel>

              <Panel title="Confirmed Payment Receipts">
                {(paymentsQuery.data?.payments.length ?? 0) === 0 ? (
                  <div className="py-8 text-center text-xs text-[#657187]">
                    No onchain payment receipts recorded for this wallet yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead>
                        <tr className="border-b border-[#E4E9F2] text-[#657187]">
                          <th className="py-2">TX HASH</th>
                          <th className="py-2">CHAIN</th>
                          <th className="py-2 text-right">AMOUNT</th>
                          <th className="py-2 text-right">STATUS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF1F7]/60">
                        {paymentsQuery.data!.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2">
                              <a
                                href={`${explorerBase}/tx/${p.transactionHash}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#2449F5] hover:underline"
                              >
                                {truncateAddress(p.transactionHash)}
                              </a>
                            </td>
                            <td className="py-2">{p.chainId}</td>
                            <td className="py-2 text-right">
                              {formatUsdgMinor(p.amountMinorUnits)}
                            </td>
                            <td className="py-2 text-right">
                              <StatusBadge label={p.status} tone="positive" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            </div>
          </>
        )}
      </div>
    </AppWorkspaceShell>
  );
}
