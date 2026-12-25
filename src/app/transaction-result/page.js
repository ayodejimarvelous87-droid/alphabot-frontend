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
    transaction.description ||
    result.plan ||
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
    <main className="min-h-screen bg-slate-100 px-4 py-8 sm:py-12 text-slate-800">
      <div className="max-w-lg mx-auto">

        <div className="text-center mb-7 print:hidden">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-900 text-white text-xl font-black tracking-tight shadow-lg">
            AB
          </div>
          <p className="text-sm font-bold tracking-wide mt-3 text-slate-600">
            ALPHABOT
          </p>
        </div>

        <section className="bg-white rounded-3xl overflow-hidden shadow-xl border border-slate-200">

          <div className={`px-6 py-8 text-center text-white ${
            successful
              ? "bg-emerald-600"
              : pending || processing || unknown
                ? "bg-amber-500"
                : "bg-red-600"
          }`}>
            <div className="mx-auto w-16 h-16 rounded-full border-2 border-white/50 flex items-center justify-center text-4xl font-bold mb-4">
              {successful ? "✓" : pending || processing || unknown ? "…" : "×"}
            </div>

            <h1 className="text-2xl font-black">
              {title}
            </h1>

            <p className="text-sm text-white/90 mt-2">
              {successful
                ? "Your transaction has been completed successfully."
                : pending
                  ? "Your transaction is awaiting admin approval."
                  : processing
                    ? airtimeProcessing
                      ? "Your airtime purchase is being verified. Please do not purchase again."
                      : "Your transaction is currently being processed."
                    : failed
                      ? "This transaction was not completed."
                      : "We have not received a confirmed transaction status yet."}
            </p>

            <span className="inline-block mt-4 px-4 py-1.5 rounded-full bg-white/20 border border-white/30 text-xs font-black tracking-widest">
              {statusLabel}
            </span>
          </div>

          <div className="p-6 sm:p-8">

            <div className="text-center pb-7 border-b border-dashed border-slate-300">
              <p className="text-xs uppercase tracking-widest font-bold text-slate-400">
                Transaction Amount
              </p>

              <h2 className="text-4xl font-black text-slate-900 mt-3">
                {formatMoney(amount)}
              </h2>

              <p className="text-sm text-slate-500 mt-2">
                {description}
              </p>
            </div>

            <div className="py-6 space-y-5">

              <div className="flex justify-between gap-4">
                <span className="text-sm text-slate-500">Recipient</span>
                <span className="text-sm font-bold text-right break-all">
                  {phone || "Not available"}
                </span>
              </div>

              <div className="flex justify-between gap-4">
                <span className="text-sm text-slate-500">Network</span>
                <span className="text-sm font-bold text-right">
                  {network || "Not available"}
                </span>
              </div>

              <div className="flex justify-between gap-4">
                <span className="text-sm text-slate-500">Transaction ID</span>
                <span className="text-xs font-bold text-right break-all max-w-[60%]">
                  {reference || transaction._id || "Not available"}
                </span>
              </div>

              <div className="flex justify-between gap-4">
                <span className="text-sm text-slate-500">Date & Time</span>
                <span className="text-sm font-bold text-right">
                  {formattedDate}
                </span>
              </div>

              <div className="border-t border-dashed border-slate-300 pt-5 space-y-4">
                <div className="flex justify-between gap-4">
                  <span className="text-sm text-slate-500">Initial Balance</span>
                  <span className="text-sm font-bold">
                    {formatMoney(balanceBefore)}
                  </span>
                </div>

                <div className="flex justify-between gap-4">
                  <span className="text-sm text-slate-500">New Balance</span>
                  <span className="text-sm font-bold text-emerald-700">
                    {formatMoney(balanceAfter)}
                  </span>
                </div>
              </div>

            </div>

            {result.message && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 mb-6">
                <p className="text-xs uppercase tracking-widest font-bold text-slate-400 mb-2">
                  Transaction Details
                </p>
                <p className="text-sm text-slate-600 leading-6">
                  {result.message}
                </p>
              </div>
            )}

            {result.epin?.pins?.length > 0 && (
              <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 mb-6">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="font-black text-slate-800">
                    Recharge PIN
                  </h2>
                  <span className="text-xs font-bold text-emerald-700">
                    READY
                  </span>
                </div>

                <div className="space-y-3">
                  {result.epin.pins.map((item, index) => (
                    <div key={index} className="bg-white rounded-lg p-3">
                      <p className="text-xs text-slate-400">
                        PIN {index + 1}
                      </p>
                      <p className="font-black text-lg tracking-wider break-all mt-1">
                        {item.pin || item}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {airtimeProcessing && (
              <section className="mb-6 print:hidden">
                <button
                  type="button"
                  onClick={checkAirtimeStatus}
                  disabled={checkingStatus}
                  className="w-full py-3 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 font-bold disabled:opacity-50"
                >
                  {checkingStatus ? "Checking status..." : "Check Airtime Status"}
                </button>

                {verificationMessage && (
                  <p className="text-center text-sm text-slate-500 mt-3">
                    {verificationMessage}
                  </p>
                )}
              </section>
            )}

            <div className="grid grid-cols-2 gap-3 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-50"
              >
                Print / Save PDF
              </button>

              <button
                type="button"
                onClick={shareReceipt}
                className="py-3 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800"
              >
                Share Receipt
              </button>
            </div>

            <button
              type="button"
              onClick={done}
              className="w-full mt-4 py-4 rounded-xl bg-emerald-600 text-white font-black text-base hover:bg-emerald-700 active:scale-[0.99] transition print:hidden"
            >
              Back to Dashboard
            </button>

            <div className="text-center mt-8 pt-5 border-t border-slate-100">
              <p className="text-sm font-black tracking-wide text-emerald-700">
                THANK YOU FOR PATRONIZING ALPHABOT!
              </p>
              <p className="text-xs text-slate-400 mt-2 font-medium">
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
          }
          section {
            box-shadow: none !important;
          }
          @page {
            margin: 12mm;
          }
        }
      `}</style>
    </main>
  );
}
