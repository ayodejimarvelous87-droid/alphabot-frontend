"use client";

const API = "https://alphabot-1.onrender.com";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  authenticateWithBiometric,
  clearBiometricToken
} from "@/lib/biometric";

export default function EnterPin() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const returnPath = searchParams.get("return") || "/dashboard";
  const service = searchParams.get("service");

  const [pin, setPin] = useState("");
  const [processing, setProcessing] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [biometricError, setBiometricError] = useState("");

  const press = (value) => {
    if (pin.length < 4) {
      setPin((prev) => prev + value);
    }
  };

  const backspace = () => {
    setPin((prev) => prev.slice(0, -1));
  };

  const handleBiometric = async () => {
    if ((service !== "data" && service !== "airtime") || processing || biometricLoading) return;

    setBiometricLoading(true);
    setBiometricError("");

    try {
      await authenticateWithBiometric();

      const biometricToken =
        localStorage.getItem("biometricToken");

      if (!biometricToken) {
        throw new Error("Biometric authorization failed.");
      }

      if (service === "airtime") {
        await enterAirtimePurchase("", biometricToken);
      } else {
        await enterDataPurchase("", biometricToken);
      }

    } catch (error) {
      console.error("BIOMETRIC AUTH ERROR:", error);

      clearBiometricToken();

      setBiometricError(
        error?.message ||
        "Fingerprint authentication failed."
      );
    } finally {
      setBiometricLoading(false);
    }
  };

  const enterAirtimePurchase = async (
    transactionPin = "",
    biometricToken = ""
  ) => {
    if (processing) return;

    setProcessing(true);

    try {
      const savedState =
        sessionStorage.getItem("alphaBotAirtimePurchaseState");

      if (!savedState) {
        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            status: "failed",
            message: "Airtime purchase information was not found.",
            returnPath: "/airtime"
          })
        );

        router.push("/transaction-result");
        return;
      }

      const state = JSON.parse(savedState);
      const token = localStorage.getItem("token");

      const res = await fetch(
        "https://alphabot-1.onrender.com/airtime/buy",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`,
            "Idempotency-Key":
              typeof crypto !== "undefined" &&
              crypto.randomUUID
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random()}`
          },
          body: JSON.stringify({
            phone: state.phone,
            network: state.network,
            amount: Number(state.amount),
            pin: transactionPin || undefined,
            biometricToken:
              biometricToken || undefined
          })
        }
      );

      const result = await res.json();

      sessionStorage.setItem(
        "alphaBotTransactionResult",
        JSON.stringify({
          ...result,
          status:
            result.status ||
            result.transaction?.status ||
            (res.ok ? "success" : "failed"),
          returnPath: "/airtime"
        })
      );

      sessionStorage.removeItem(
        "alphaBotAirtimePurchaseState"
      );

      clearBiometricToken();

      router.push("/transaction-result");

    } catch (error) {
      console.error("AIRTIME PURCHASE ERROR:", error);
      clearBiometricToken();

      sessionStorage.setItem(
        "alphaBotTransactionResult",
        JSON.stringify({
          status: "failed",
          message: "Connection error",
          returnPath: "/airtime"
        })
      );

      sessionStorage.removeItem(
        "alphaBotAirtimePurchaseState"
      );

      router.push("/transaction-result");
    }
  };

  const enterDataPurchase = async (
    transactionPin = "",
    biometricToken = ""
  ) => {
    if (processing) return;

    setProcessing(true);

    try {
      const savedState =
        sessionStorage.getItem("alphaBotDataPurchaseState");

      if (!savedState) {
        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            status: "failed",
            message: "Data purchase information was not found.",
            returnPath: "/data"
          })
        );

        router.push("/transaction-result");
        return;
      }

      const state = JSON.parse(savedState);

      const plansRes = await fetch(
        "https://alphabot-1.onrender.com/data/plans"
      );

      if (!plansRes.ok) {
        throw new Error("Unable to load data plans.");
      }

      const plansData = await plansRes.json();
      const providers = plansData.providers || {};

      const networkPlans =
        state.network &&
        providers[state.network] &&
        typeof providers[state.network] === "object"
          ? providers[state.network]
          : {};

      const categoryPlans =
        state.category &&
        Array.isArray(networkPlans[state.category])
          ? networkPlans[state.category]
          : Object.values(networkPlans)
              .filter(Array.isArray)
              .flat();

      const searchText =
        String(state.search || "").toLowerCase();

      const filteredPlans = categoryPlans.filter((plan) => {
        const text = (
          plan.data_plan ||
          plan.name ||
          plan.size ||
          plan.datasize ||
          ""
        ).toLowerCase();

        return text.includes(searchText);
      });

      const selected =
        filteredPlans.find((plan) =>
          String(plan.provider || "").toLowerCase() ===
            String(state.selectedProvider || "").toLowerCase() &&
          String(
            plan.variation_id ||
            plan.providerPlanId ||
            plan.id ||
            ""
          ) ===
            String(state.selectedVariationId || "")
        ) ||
        filteredPlans[Number(state.selectedPlan)];

      if (!selected) {
        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            status: "failed",
            message: "Selected data plan was not found.",
            returnPath: "/data"
          })
        );

        sessionStorage.removeItem(
          "alphaBotDataPurchaseState"
        );

        router.push("/transaction-result");
        return;
      }

      const token = localStorage.getItem("token");

      const res = await fetch(
        "https://alphabot-1.onrender.com/data/buy",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`,
            "Idempotency-Key":
              typeof crypto !== "undefined" &&
              crypto.randomUUID
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random()}`
          },
          body: JSON.stringify({
            phone: state.phone,
            network:
              selected.network ||
              selected.service_name ||
              "",
            plan:
              selected.data_plan ||
              selected.name ||
              selected.datasize,
            amount: Number(
              selected.display_price ||
              selected.reseller_price ||
              selected.price
            ),
            pin: transactionPin || undefined,
            biometricToken:
              biometricToken || undefined,
            provider: selected.provider,
            variation_id: selected.variation_id
          })
        }
      );

      const result = await res.json();

      sessionStorage.setItem(
        "alphaBotTransactionResult",
        JSON.stringify({
          ...result,
          status:
            result.status ||
            result.transaction?.status ||
            (res.ok ? "success" : "failed"),
          returnPath: "/data"
        })
      );

      sessionStorage.removeItem(
        "alphaBotDataPurchaseState"
      );

      clearBiometricToken();

      router.push("/transaction-result");

    } catch (error) {
      console.error("DATA PURCHASE ERROR:", error);

      clearBiometricToken();

      sessionStorage.setItem(
        "alphaBotTransactionResult",
        JSON.stringify({
          status: "failed",
          message: error?.message || "Connection error",
          returnPath: "/data"
        })
      );

      sessionStorage.removeItem(
        "alphaBotDataPurchaseState"
      );

      router.push("/transaction-result");

    } finally {
      setProcessing(false);
    }
  };

  const enterPin = async () => {
    if (pin.length !== 4) return;

    if (service === "airtime") {
      if (processing) return;

      setProcessing(true);

      try {
        const savedState =
          sessionStorage.getItem("alphaBotAirtimePurchaseState");

        if (!savedState) {
          sessionStorage.setItem(
            "alphaBotTransactionResult",
            JSON.stringify({
              status: "failed",
              message: "Airtime purchase information was not found.",
              returnPath: "/airtime"
            })
          );

          router.push("/transaction-result");
          return;
        }

        const state = JSON.parse(savedState);
        const token = localStorage.getItem("token");

        const res = await fetch(
          "https://alphabot-1.onrender.com/airtime/buy",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`,
              "idempotency-key": crypto.randomUUID()
            },
            body: JSON.stringify({
              phone: state.phone,
              network: state.network,
              amount: Number(state.amount),
              pin
            })
          }
        );

        const data = await res.json();

        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            ...data,
            status: data.status || (res.ok ? "success" : "failed"),
            returnPath: "/airtime"
          })
        );

        sessionStorage.removeItem(
          "alphaBotAirtimePurchaseState"
        );

        router.push("/transaction-result");

      } catch (error) {
        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            status: "failed",
            message: "Connection error",
            returnPath: "/airtime"
          })
        );

        sessionStorage.removeItem(
          "alphaBotAirtimePurchaseState"
        );

        router.push("/transaction-result");
      }

      return;
    }

    if (service === "autopilot") {
      if (processing) return;

      setProcessing(true);

      try {
        const savedState =
          sessionStorage.getItem(
            "alphaBotAutoPilotPurchaseState"
          );

        if (!savedState) {
          sessionStorage.setItem(
            "alphaBotTransactionResult",
            JSON.stringify({
              status: "failed",
              message:
                "AutoPilot subscription information was not found.",
              returnPath: "/autopilot"
            })
          );

          router.push("/transaction-result");
          return;
        }

        const state = JSON.parse(savedState);

        const token =
          localStorage.getItem("token");

        const biometricToken =
          localStorage.getItem("biometricToken");

        const idempotencyKey =
          typeof crypto !== "undefined" &&
          crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random()}`;

        const res = await fetch(
          "https://alphabot-1.onrender.com/daily-data/subscribe",
          {
            method: "POST",

            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`,
              "Idempotency-Key": idempotencyKey
            },

            body: JSON.stringify({
              planId: state.planId,
              targetPhone: state.targetPhone,
              pin,
              biometricToken:
                biometricToken || undefined
            })
          }
        );

        const result = await res.json();

        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            ...result,
            status:
              result.status ||
              (res.ok ? "success" : "failed"),
            returnPath: "/autopilot"
          })
        );

        sessionStorage.removeItem(
          "alphaBotAutoPilotPurchaseState"
        );

        router.push("/transaction-result");

      } catch (error) {

        console.error(
          "AUTOPILOT PURCHASE ERROR:",
          error
        );

        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            status: "failed",
            message: "Connection error",
            returnPath: "/autopilot"
          })
        );

        sessionStorage.removeItem(
          "alphaBotAutoPilotPurchaseState"
        );

        router.push("/transaction-result");
      }

      return;
    }

    if (service === "data") {
      if (pin.length !== 4) return;

      await enterDataPurchase(pin, "");
      return;
    }

    if (service === "airtime") {
      if (pin.length !== 4) return;

      await enterAirtimePurchase(pin, "");
      return;
    }

    if (service === "electricity") {
      if (processing) return;

      setProcessing(true);

      try {
        const savedState =
          sessionStorage.getItem(
            "alphaBotElectricityPurchaseState"
          );

        if (!savedState) {
          sessionStorage.setItem(
            "alphaBotTransactionResult",
            JSON.stringify({
              status: "failed",
              message:
                "Electricity payment information was not found.",
              returnPath: "/electricity"
            })
          );

          router.push("/transaction-result");
          return;
        }

        const state = JSON.parse(savedState);
        const token = localStorage.getItem("token");

        const res = await fetch(
          "https://alphabot-1.onrender.com/electricity/pay",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`,
              "Idempotency-Key":
                typeof crypto !== "undefined" &&
                crypto.randomUUID
                  ? crypto.randomUUID()
                  : `${Date.now()}-${Math.random()}`
            },
            body: JSON.stringify({
              phone: state.phone,
              disco: state.disco,
              meterNumber: state.meterNumber,
              meterType: state.meterType,
              amount: Number(state.amount),
              pin
            })
          }
        );

        const result = await res.json();

        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            ...result,
            status:
              result.status ||
              (res.ok ? "success" : "failed"),
            returnPath: "/electricity"
          })
        );

        sessionStorage.removeItem(
          "alphaBotElectricityPurchaseState"
        );

        router.push("/transaction-result");

      } catch (error) {
        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            status: "failed",
            message: "Connection error",
            returnPath: "/electricity"
          })
        );

        sessionStorage.removeItem(
          "alphaBotElectricityPurchaseState"
        );

        router.push("/transaction-result");
      }

      return;
    }

    if (service === "tv") {
      if (processing) return;

      setProcessing(true);

      try {
        const savedState =
          sessionStorage.getItem(
            "alphaBotTVPurchaseState"
          );

        if (!savedState) {
          sessionStorage.setItem(
            "alphaBotTransactionResult",
            JSON.stringify({
              status: "failed",
              message:
                "TV subscription information was not found.",
              returnPath: "/tv"
            })
          );

          router.push("/transaction-result");
          return;
        }

        const state = JSON.parse(savedState);
        const token = localStorage.getItem("token");

        const res = await fetch(
          "https://alphabot-1.onrender.com/tv/subscribe",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`,
              "Idempotency-Key":
                typeof crypto !== "undefined" &&
                crypto.randomUUID
                  ? crypto.randomUUID()
                  : `${Date.now()}-${Math.random()}`
            },
            body: JSON.stringify({
              provider: state.provider,
              smartCardNumber: state.smartCardNumber,
              variation_id: state.tvPackage,
              amount: Number(state.amount),
              pin
            })
          }
        );

        const result = await res.json();

        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            ...result,
            status:
              result.status ||
              (res.ok ? "success" : "failed"),
            returnPath: "/tv"
          })
        );

        sessionStorage.removeItem(
          "alphaBotTVPurchaseState"
        );

        router.push("/transaction-result");

      } catch (error) {
        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            status: "failed",
            message: "Connection error",
            returnPath: "/tv"
          })
        );

        sessionStorage.removeItem(
          "alphaBotTVPurchaseState"
        );

        router.push("/transaction-result");
      }

      return;
    }

    if (service === "betting") {
      if (processing) return;

      setProcessing(true);

      try {
        const savedState =
          sessionStorage.getItem(
            "alphaBotBettingPurchaseState"
          );

        if (!savedState) {
          sessionStorage.setItem(
            "alphaBotTransactionResult",
            JSON.stringify({
              status: "failed",
              message:
                "Betting funding information was not found.",
              returnPath: "/betting"
            })
          );

          router.push("/transaction-result");
          return;
        }

        const state = JSON.parse(savedState);
        const token = localStorage.getItem("token");

        const idempotencyKey =
          typeof crypto !== "undefined" &&
          crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random()}`;

        const res = await fetch(
          `${API}/betting/fund`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`,
              "Idempotency-Key": idempotencyKey
            },
            body: JSON.stringify({
              customer_id: state.customerId,
              service_id: state.provider,
              amount: Number(state.amount),
              pin
            })
          }
        );

        const result = await res.json();

        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            ...result,
            status:
              result.status ||
              (res.ok ? "success" : "failed"),
            returnPath: "/betting"
          })
        );

        sessionStorage.removeItem(
          "alphaBotBettingPurchaseState"
        );

        router.push("/transaction-result");

      } catch (error) {
        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            status: "failed",
            message: "Connection error",
            returnPath: "/betting"
          })
        );

        sessionStorage.removeItem(
          "alphaBotBettingPurchaseState"
        );

        router.push("/transaction-result");
      }

      return;
    }

    if (service === "exam-pin") {
      if (processing) return;

      setProcessing(true);

      try {
        const savedState =
          sessionStorage.getItem(
            "alphaBotExamPinPurchaseState"
          );

        if (!savedState) {
          sessionStorage.setItem(
            "alphaBotTransactionResult",
            JSON.stringify({
              status: "failed",
              message:
                "Exam PIN purchase information was not found.",
              returnPath: "/exam-pin"
            })
          );

          router.push("/transaction-result");
          return;
        }

        const state = JSON.parse(savedState);
        const token = localStorage.getItem("token");

        const idempotencyKey =
          typeof crypto !== "undefined" &&
          crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random()}`;

        const res = await fetch(
          "https://alphabot-1.onrender.com/exam-pin",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`,
              "Idempotency-Key": idempotencyKey
            },
            body: JSON.stringify({
              phone: state.phone,
              exam: state.exam,
              quantity: Number(state.quantity),
              pin
            })
          }
        );

        const result = await res.json();

        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            ...result,
            status:
              result.status ||
              (res.ok ? "success" : "failed"),
            returnPath: "/exam-pin"
          })
        );

        sessionStorage.removeItem(
          "alphaBotExamPinPurchaseState"
        );

        router.push("/transaction-result");

      } catch (error) {
        sessionStorage.setItem(
          "alphaBotTransactionResult",
          JSON.stringify({
            status: "failed",
            message: "Connection error",
            returnPath: "/exam-pin"
          })
        );

        sessionStorage.removeItem(
          "alphaBotExamPinPurchaseState"
        );

        router.push("/transaction-result");
      }

      return;
    }

    if (service === "recharge-pin") {
      if (processing) return;

      setProcessing(true);

      try {
        const savedState =
          sessionStorage.getItem(
            "alphaBotRechargePinPurchaseState"
          );

        if (!savedState) {
          sessionStorage.setItem(
            "alphaBotRechargePinResult",
            JSON.stringify({
              status: "failed",
              message:
                "Recharge PIN purchase information was not found."
            })
          );

          router.push("/recharge-pin");
          return;
        }

        const state = JSON.parse(savedState);
        const token = localStorage.getItem("token");

        const idempotencyKey =
          sessionStorage.getItem(
            "alphaBotEPinIdempotencyKey"
          ) ||
          (
            typeof crypto !== "undefined" &&
            crypto.randomUUID
              ? crypto.randomUUID()
              : `EPIN-${Date.now()}-${Math.random().toString(36).slice(2)}`
          );

        sessionStorage.setItem(
          "alphaBotEPinIdempotencyKey",
          idempotencyKey
        );

        const res = await fetch(
          "https://alphabot-1.onrender.com/epin/buy",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${token}`,
              "Idempotency-Key": idempotencyKey
            },
            body: JSON.stringify({
              phone: state.phone,
              network: state.network,
              amount: Number(state.amount),
              quantity: Number(state.quantity),
              pin
            })
          }
        );

        const result = await res.json();

        sessionStorage.setItem(
          "alphaBotRechargePinResult",
          JSON.stringify({
            ...result,
            status:
              result.status ||
              (res.ok ? "successful" : "failed")
          })
        );

        sessionStorage.removeItem(
          "alphaBotRechargePinPurchaseState"
        );

        sessionStorage.removeItem(
          "alphaBotEPinIdempotencyKey"
        );

        router.push("/recharge-pin");

      } catch (error) {

        sessionStorage.setItem(
          "alphaBotRechargePinResult",
          JSON.stringify({
            status: "failed",
            message: "Connection error"
          })
        );

        sessionStorage.removeItem(
          "alphaBotRechargePinPurchaseState"
        );

        sessionStorage.removeItem(
          "alphaBotEPinIdempotencyKey"
        );

        router.push("/recharge-pin");
      }

      return;
    }

    const separator =
      returnPath.includes("?") ? "&" : "?";

    router.push(
      `${returnPath}${separator}authorized=1${service ? `&service=${service}` : ""}`
    );
  };

  return (
    <main className="min-h-screen bg-zinc-50 text-zinc-950 dark:bg-black dark:text-white flex flex-col">

      <div className="px-5 pt-6">
        <button
          type="button"
          onClick={() => router.back()}
          className="text-zinc-500 dark:text-zinc-400 text-sm font-bold"
        >
          ← Back
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-6 pb-10">

        <div className="text-center mb-8">

          {(service === "airtime" || service === "data" || service === "electricity" || service === "tv" || service === "betting" || service === "exam-pin" || service === "recharge-pin") && processing && (
            <div className="mb-5 text-sm font-bold text-blue-600 dark:text-blue-400">
              Processing transaction...
            </div>
          )}

          <div className="text-4xl mb-4">🔐</div>

          <h1 className="text-2xl font-black text-zinc-950 dark:text-white">
            Enter Transaction PIN
          </h1>

          <p className="text-sm text-zinc-500 dark:text-zinc-500 mt-2">
            Enter your 4-digit PIN to continue
          </p>
        </div>

        <div className="flex gap-4 mb-10">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className={`w-4 h-4 rounded-full border ${
                pin.length > index
                  ? "bg-zinc-950 border-zinc-950 dark:bg-white dark:border-white"
                  : "border-zinc-300 dark:border-zinc-600"
              }`}
            />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-4 w-full max-w-xs">

          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(
            (number) => (
              <button
                key={number}
                type="button"
                onClick={() => press(number)}
                className="h-16 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white text-2xl font-bold shadow-sm dark:shadow-none active:scale-95 transition"
              >
                {number}
              </button>
            )
          )}

          <button
            type="button"
            onClick={backspace}
            className="h-16 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white text-sm font-bold shadow-sm dark:shadow-none active:scale-95 transition"
          >
            ← Back
          </button>

          <button
            type="button"
            onClick={() => press("0")}
            className="h-16 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white text-2xl font-bold shadow-sm dark:shadow-none active:scale-95 transition"
          >
            0
          </button>

          <button
            type="button"
            onClick={enterPin}
            disabled={pin.length !== 4}
            className="h-16 rounded-2xl bg-blue-600 text-white text-sm font-black disabled:opacity-30 active:scale-95 transition"
          >
            Enter
          </button>

        </div>

        {(service === "data" || service === "airtime") && (
          <div className="w-full max-w-xs mt-5">
            <button
              type="button"
              onClick={handleBiometric}
              disabled={processing || biometricLoading}
              className="w-full h-14 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white font-black shadow-sm dark:shadow-none active:scale-95 transition disabled:opacity-40"
            >
              {biometricLoading
                ? "Verifying fingerprint..."
                : "🔐 Use fingerprint instead"}
            </button>

            {biometricError && (
              <p className="text-center text-red-600 dark:text-red-400 text-xs font-bold mt-3">
                {biometricError}
              </p>
            )}
          </div>
        )}

      </div>

    </main>
  );
}
