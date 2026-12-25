"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function TransactionResultPage() {
  const router = useRouter();
  const [result, setResult] = useState(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState("");

  useEffect(() => {
    let attempts = 0;
    let timer;

    const loadResult = () => {
      attempts++;

      try {
        const saved = sessionStorage.getItem("alphaBotTransactionResult");

        if (saved) {
          setResult(JSON.parse(saved));
          return;
        }
      } catch (error) {
        console.error("Transaction result read error:", error);
      }

      if (attempts < 10) {
        timer = setTimeout(loadResult, 150);
      } else {
        router.replace("/dashboard");
      }
    };

    loadResult();

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [router]);

  useEffect(() => {
    if (
      !result ||
      result.returnPath !== "/airtime" ||
      !result.reference ||
      (result.status !== "processing" &&
        result.transaction?.status !== "processing")
    ) return;

    let cancelled = false;

    const verifyAirtime = async () => {
      const token = localStorage.getItem("token");
      if (!token) return;

      for (let attempt = 0; attempt < 12; attempt++) {
        if (cancelled) return;

        try {
          const response = await fetch(
            `https://alphabot-1.onrender.com/airtime/verify/${encodeURIComponent(result.reference)}`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`
              }
            }
          );

          const data = await response.json();
          const status = String(data.status || "").toLowerCase();

          if (["successful", "refunded", "failed", "cancelled"].includes(status)) {
            if (cancelled) return;

            setResult((current) => {
              const updated = {
                ...current,
                ...data,
                status,
                transaction: current.transaction
                  ? { ...current.transaction, status }
                  : current.transaction
              };

              sessionStorage.setItem(
                "alphaBotTransactionResult",
                JSON.stringify(updated)
              );

              return updated;
            });

            return;
          }
        } catch (error) {
          console.error("Airtime verification check failed:", error);
        }

        if (attempt < 11) {
          await new Promise((resolve) => setTimeout(resolve, 5000));
        }
      }
    };

    verifyAirtime();

    return () => {
      cancelled = true;
    };
  }, [result]);

  if (!result) {
    return (
      <main className="min-h-screen bg-slate-100 flex items-center justify-center">
        <p className="text-slate-500">Loading receipt...</p>
      </main>
    );
  }

  const finalStatus = String(
    result.status || result.transaction?.status || ""
  ).toLowerCase();

  const successful = ["success", "successful"].includes(finalStatus);
  const pending = finalStatus === "pending";
  const processing = finalStatus === "processing";
  const failed = ["failed", "refunded", "cancelled"].includes(finalStatus);
  const unknown = !successful && !pending && !processing && !failed;

  const airtimeProcessing =
    processing && result.returnPath === "/airtime";

  const title = successful
    ? "Transaction Successful"
    : pending
      ? "Awaiting Approval"
      : processing
        ? "Transaction Processing"
        : failed
          ? "Transaction Not Completed"
          : "Transaction Status Unconfirmed";

  const statusLabel = successful
    ? "SUCCESSFUL"
    : pending
      ? "PENDING"
      : processing
        ? "PROCESSING"
        : failed
          ? finalStatus.toUpperCase()
          : "UNCONFIRMED";

  const transaction = result.transaction || {};
  const data = result.data || {};

  const amount = transaction.amount ?? data.amount ?? result.amount;
  const phone =
    data.phone ||
    transaction.dataPhone ||
    transaction.phone ||
    result.phone;

  const network =
    data.network ||
    transaction.network ||
    result.network;

  const description =
    data.plan ||
    result.plan ||
    transaction.description ||
    result.service ||
    "AlphaBot transaction";

  const reference =
    result.reference ||
    transaction.reference ||
    data.reference;

  const balanceBefore = transaction.balanceBefore;
  const balanceAfter =
    result.balance ??
    result.balanceAfter ??
    transaction.balanceAfter;

  const dateValue =
    transaction.createdAt ||
    data.createdAt ||
    result.createdAt ||
    result.purchaseDate ||
    result.date;

  const formattedDate = dateValue
    ? new Date(dateValue).toLocaleString("en-NG", {
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "Not available";

  const formatMoney = (value) => {
    const number = Number(value);

    return Number.isFinite(number)
      ? `₦${number.toLocaleString("en-NG", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        })}`
      : "Not available";
  };

  const done = () => {
    sessionStorage.removeItem("alphaBotTransactionResult");
    router.push(result.returnPath || "/dashboard");
  };

  const shareReceipt = async () => {
    const receiptText = [
      "ALPHABOT TRANSACTION RECEIPT",
      `Status: ${statusLabel}`,
      `Amount: ${formatMoney(amount)}`,
      `Service: ${description}`,
      `Recipient: ${phone || "N/A"}`,
      `Network: ${network || "N/A"}`,
      `Reference: ${reference || "N/A"}`,
      `Date: ${formattedDate}`
    ].join("\n");

    try {
      if (navigator.share) {
        await navigator.share({
          title: "AlphaBot Transaction Receipt",
          text: receiptText
        });
      } else {
        await navigator.clipboard.writeText(receiptText);
        setVerificationMessage("Receipt details copied.");
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        setVerificationMessage("Unable to share receipt.");
      }
    }
  };

  const checkAirtimeStatus = async () => {
    if (checkingStatus || !reference) return;

    setCheckingStatus(true);
    setVerificationMessage("");

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `https://alphabot-1.onrender.com/airtime/verify/${encodeURIComponent(reference)}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const responseData = await response.json();
      const status = String(responseData.status || "").toLowerCase();

      if (["successful", "refunded", "failed", "cancelled"].includes(status)) {
        setResult((current) => {
          const updated = {
            ...current,
            ...responseData,
            status,
            transaction: current.transaction
              ? { ...current.transaction, status }
              : current.transaction
          };

          sessionStorage.setItem(
            "alphaBotTransactionResult",
            JSON.stringify(updated)
          );

          return updated;
        });
      } else {
        setVerificationMessage(
          responseData.message ||
          "Your airtime request is still being verified. Please check again shortly."
        );
      }
    } catch (error) {
      setVerificationMessage("Unable to check status. Please try again.");
    } finally {
      setCheckingStatus(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f3f6f5] px-3 py-5 sm:px-5 sm:py-8 text-slate-800 flex items-center justify-center">
      <div className="w-full max-w-md mx-auto">

        <div className="flex items-center justify-center gap-2 mb-4 print:hidden">
          <div className="w-9 h-9 rounded-xl bg-slate-950 text-white flex items-center justify-center text-sm font-black shadow-md">
            AB
          </div>
          <span className="text-sm font-black tracking-[0.18em] text-slate-700">
            ALPHABOT
          </span>
        </div>

        <section className="receipt-card bg-white rounded-[28px] overflow-hidden border border-slate-200/80 shadow-[0_18px_55px_rgba(15,23,42,0.10)]">

          <div className={`px-5 py-5 text-center text-white ${
            successful
              ? "bg-gradient-to-br from-emerald-500 to-emerald-700"
              : pending || processing || unknown
                ? "bg-gradient-to-br from-amber-400 to-amber-600"
                : "bg-gradient-to-br from-rose-500 to-red-700"
          }`}>
            <div className="mx-auto w-11 h-11 rounded-full border border-white/50 bg-white/10 flex items-center justify-center text-2xl font-bold mb-2">
              {successful ? "✓" : pending || processing || unknown ? "…" : "×"}
            </div>

            <h1 className="text-xl font-black tracking-tight">
              {title}
            </h1>

            <p className="text-xs text-white/90 mt-1">
              {successful
                ? "Your transaction has been completed successfully."
                : pending
                  ? "Your transaction is awaiting admin approval."
                  : processing
                    ? airtimeProcessing
                      ? "Your airtime purchase is being verified. Please do not purchase again."
                      : "Your transaction is currently being processed."
                    : failed
                      ? finalStatus === "refunded"
                        ? "The purchase failed. Your wallet has been refunded."
                        : "This transaction was not completed."
                      : "We have not received a confirmed transaction status yet."}
            </p>

            <span className="inline-flex mt-3 px-3 py-1 rounded-full bg-white/20 border border-white/30 text-[10px] font-black tracking-[0.18em]">
              {statusLabel}
            </span>
          </div>

          <div className="px-5 py-5 sm:px-6">

            <div className="text-center pb-4 border-b border-dashed border-slate-200">
              <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-400">
                Transaction Amount
              </p>
              <h2 className="text-3xl font-black tracking-tight text-slate-950 mt-1.5">
                {formatMoney(amount)}
              </h2>
              <p className="text-xs font-semibold text-slate-500 mt-1">
                {description}
              </p>
            </div>

            <div className="py-4 space-y-3">
              {[
                ["Recipient", phone || "Not available"],
                ["Network", network || "Not available"],
                ["Transaction ID", reference || transaction._id || "Not available"],
                ["Date & Time", formattedDate]
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3">
                  <span className="text-xs text-slate-400 font-medium shrink-0">
                    {label}
                  </span>
                  <span className={`text-xs font-bold text-slate-800 text-right ${
                    label === "Transaction ID" ? "break-all max-w-[62%]" : "max-w-[65%]"
                  }`}>
                    {value}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 space-y-3">
              <div className="flex justify-between items-center gap-3">
                <span className="text-xs text-slate-500">Initial Balance</span>
                <span className="text-xs font-bold text-slate-800">
                  {formatMoney(balanceBefore)}
                </span>
              </div>
              <div className="flex justify-between items-center gap-3">
                <span className="text-xs text-slate-500">New Balance</span>
                <span className="text-xs font-black text-emerald-700">
                  {formatMoney(balanceAfter)}
                </span>
              </div>
            </div>

            {result.message && (
              <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5">
                <p className="text-xs text-slate-500 leading-relaxed">
                  {result.message}
                </p>
              </div>
            )}

            {result.epin?.pins?.length > 0 && (
              <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 mt-3">
                <div className="flex justify-between items-center mb-3">
                  <h2 className="text-sm font-black text-slate-800">Recharge PIN</h2>
                  <span className="text-[10px] font-bold text-emerald-700">READY</span>
                </div>
                <div className="space-y-2">
                  {result.epin.pins.map((item, index) => (
                    <div key={index} className="bg-white rounded-lg p-3">
                      <p className="text-[10px] text-slate-400">PIN {index + 1}</p>
                      <p className="font-black text-base tracking-wider break-all mt-1">
                        {item.pin || item}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {airtimeProcessing && (
              <section className="mt-3 print:hidden">
                <button
                  type="button"
                  onClick={checkAirtimeStatus}
                  disabled={checkingStatus}
                  className="w-full py-2.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-bold disabled:opacity-50"
                >
                  {checkingStatus ? "Checking status..." : "Check Airtime Status"}
                </button>
                {verificationMessage && (
                  <p className="text-center text-xs text-slate-500 mt-2">
                    {verificationMessage}
                  </p>
                )}
              </section>
            )}

            <div className="grid grid-cols-2 gap-2.5 mt-4 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="py-3 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition"
              >
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={shareReceipt}
                className="py-3 rounded-xl bg-slate-950 text-white font-bold text-xs hover:bg-slate-800 transition"
              >
                Share Receipt
              </button>
            </div>

            <button
              type="button"
              onClick={done}
              className="w-full mt-2.5 py-3 rounded-xl bg-emerald-600 text-white font-black text-sm hover:bg-emerald-700 active:scale-[0.99] transition print:hidden"
            >
              Back to Dashboard
            </button>

            <div className="text-center mt-4 pt-3 border-t border-slate-100">
              <p className="text-[10px] font-black tracking-[0.14em] text-emerald-700">
                THANK YOU FOR PATRONIZING ALPHABOT!
              </p>
              <p className="text-[10px] text-slate-400 mt-1 font-medium">
                Powering Possibilities.
              </p>
            </div>

          </div>
        </section>

      </div>

      <style jsx global>{`
        @media print {
          body {
            background: white !important;
          }
          main {
            background: white !important;
            padding: 0 !important;
            min-height: auto !important;
          }
          .receipt-card {
            box-shadow: none !important;
            border: 1px solid #e2e8f0 !important;
          }
          @page {
            margin: 10mm;
          }
        }
      `}</style>
    </main>
  );
}
