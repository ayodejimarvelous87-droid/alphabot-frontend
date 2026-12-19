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
        const saved =
          sessionStorage.getItem("alphaBotTransactionResult");

        if (saved) {
          const parsed = JSON.parse(saved);

          setResult(parsed);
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
      <main className="min-h-screen bg-[#050505] text-white flex items-center justify-center">
        <p className="text-zinc-500">
          Loading...
        </p>
      </main>
    );
  }

  const successful = result.status === "success" || result.status === "successful";
  const pending =
    result.status === "pending" ||
    result.transaction?.status === "pending";

  const processing =
    result.status === "processing" ||
    result.transaction?.status === "processing";

  const airtimeProcessing =
    processing && result.returnPath === "/airtime";

  const title = successful
    ? "Transaction Successful"
    : pending
    ? "Awaiting Admin Approval"
    : processing
    ? "Transaction Processing"
    : "Transaction Failed";

  const icon = successful
    ? "✓"
    : pending
    ? "⏳"
    : processing
    ? "..."
    : "×";

  const checkAirtimeStatus = async () => {
    if (checkingStatus || !result?.reference) return;

    setCheckingStatus(true);
    setVerificationMessage("");

    try {
      const token = localStorage.getItem("token");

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
      } else {
        setVerificationMessage(
          data.message || "Your airtime request is still being verified. Please check again shortly."
        );
      }
    } catch (error) {
      setVerificationMessage("Unable to check status. Please try again.");
    } finally {
      setCheckingStatus(false);
    }
  };

  const done = () => {
    sessionStorage.removeItem(
      "alphaBotTransactionResult"
    );

    router.push(
      result.returnPath || "/dashboard"
    );
  };

  return (
    <main className="min-h-screen bg-[#050505] text-white px-5 py-8 flex items-center justify-center">

      <div className="w-full max-w-md">

        {/* AlphaBot AB Logo */}

        <div className="flex justify-center mb-10">

          <div className="relative">

            <div className="absolute inset-0 rounded-[2rem] bg-blue-600/20 blur-2xl" />

            <div className="relative w-24 h-24 rounded-[2rem] border border-zinc-700 bg-zinc-950 flex items-center justify-center shadow-2xl">

              <span className="text-3xl font-black tracking-[-0.15em] mr-1">
                AB
              </span>

            </div>

          </div>

        </div>


        {/* Result */}

        <div className="text-center">

          <div
            className={`mx-auto w-20 h-20 rounded-full border flex items-center justify-center text-4xl font-black ${
              successful
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                : pending
                ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-400"
                : processing
                ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-400"
                : "border-red-500/40 bg-red-500/10 text-red-400"
            }`}
          >
            {icon}
          </div>

          <h1 className="text-3xl font-black mt-7">
            {title}
          </h1>

          <p className="text-zinc-400 mt-3 leading-6">
            {successful
              ? "Thank you for choosing AlphaBot. Your transaction has been completed successfully."
              : pending
              ? "Your transaction has been received and is awaiting admin approval. Your wallet has not been debited."
              : processing
              ? airtimeProcessing
                ? "Your airtime request is being verified. Your wallet has already been debited. Do not submit the purchase again while this request is being checked."
                : "Thank you for choosing AlphaBot. Your transaction is currently being processed."
              : "We are sorry, but your transaction could not be completed."}
          </p>

        </div>


        {/* Transaction Message */}

        {result.message && (
          <section className="mt-8 rounded-3xl border border-zinc-800 bg-zinc-950 p-5">

            <p className="text-xs uppercase tracking-widest text-zinc-500">
              Transaction Details
            </p>

            <p className="text-sm text-zinc-300 mt-3 leading-6">
              {result.message}
            </p>

          </section>
        )}


        {/* Recharge PIN */}

        {result.epin?.pins?.length > 0 && (
          <section className="mt-5 rounded-3xl border border-zinc-800 bg-zinc-950 p-5">

            <div className="flex items-center justify-between">

              <h2 className="font-black text-lg">
                🔐 Recharge PIN
              </h2>

              <span className="text-xs text-emerald-400 font-bold">
                READY
              </span>

            </div>

            <div className="mt-4 space-y-3">

              {result.epin.pins.map((item, index) => {

                const value =
                  item.pin || item;

                return (
                  <div
                    key={index}
                    className="rounded-2xl bg-[#050505] border border-zinc-800 p-4"
                  >

                    <p className="text-xs text-zinc-500">
                      PIN {index + 1}
                    </p>

                    <p className="text-xl font-black tracking-wider mt-2 break-all">
                      {value}
                    </p>

                  </div>
                );

              })}

            </div>

          </section>
        )}


        {/* Reference */}

        {result.reference && (
          <div className="mt-6 text-center">

            <p className="text-xs text-zinc-600 uppercase tracking-widest">
              Reference
            </p>

            <p className="text-xs text-zinc-500 mt-2 break-all">
              {result.reference}
            </p>

          </div>
        )}


        {airtimeProcessing && (
          <section className="mt-6">
            <button
              type="button"
              onClick={checkAirtimeStatus}
              disabled={checkingStatus}
              className="w-full py-4 rounded-2xl border border-blue-500/40 bg-blue-600/10 text-blue-300 font-bold disabled:opacity-50"
            >
              {checkingStatus ? "Checking status..." : "Check status"}
            </button>

            {verificationMessage && (
              <p className="text-center text-sm text-zinc-400 mt-3">
                {verificationMessage}
              </p>
            )}
          </section>
        )}

        {/* Done */}

        <button
          type="button"
          onClick={done}
          className="w-full mt-8 py-4 rounded-2xl bg-white text-black font-black text-lg active:scale-[0.98] transition"
        >
          Done
        </button>


        <p className="text-center text-xs text-zinc-600 mt-5">
          Thank you for choosing AlphaBot.
        </p>

      </div>

    </main>
  );
}
