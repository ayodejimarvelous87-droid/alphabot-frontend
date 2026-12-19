"use client";

import { useState } from "react";
import Link from "next/link";

const formatDeliveryWindow = (estimate) => {
  if (!estimate?.expectedFrom || !estimate?.expectedTo) {
    return null;
  }

  const from = new Date(estimate.expectedFrom);
  const to = new Date(estimate.expectedTo);

  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime())
  ) {
    return null;
  }

  const options = {
    day: "numeric",
    month: "short"
  };

  return `${from.toLocaleDateString("en-NG", options)} – ${to.toLocaleDateString("en-NG", options)}`;
};

export default function CheckoutPage() {
  const [cart] = useState(() => {
    if (typeof window === "undefined") {
      return [];
    }

    try {
      return JSON.parse(
        localStorage.getItem("alphabotMarketplaceCart") || "[]"
      );
    } catch {
      return [];
    }
  });
  const [mounted] = useState(
    () => typeof window !== "undefined"
  );

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    note: "",
  });

  const [placed, setPlaced] = useState(false);
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState("");
  const [receiverAddressCode, setReceiverAddressCode] = useState(null);
  const [shippingQuotes, setShippingQuotes] = useState({});
  const [selectedCouriers, setSelectedCouriers] = useState({});
  const [placingOrder, setPlacingOrder] = useState(false);

  const updateField = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    if (
      ["firstName", "lastName", "phone", "address", "city", "state"].includes(
        field
      )
    ) {
      setReceiverAddressCode(null);
      setShippingQuotes({});
      setSelectedCouriers({});
      setShippingError("");
    }
  };

  const subtotal = cart.reduce(
    (total, item) =>
      total + Number(item.price || 0) * Number(item.quantity || 1),
    0
  );

  const deliveryFee = Object.values(selectedCouriers).reduce(
    (total, courier) => total + Number(courier?.amount || 0),
    0
  );

  const protectionFee = 500;

  const total = subtotal + deliveryFee + protectionFee;

  const getShippingRates = async () => {
    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      !form.phone ||
      !form.address ||
      !form.city ||
      !form.state
    ) {
      alert("Please complete your delivery details first.");
      return;
    }

    if (!cart.length) {
      alert("Your cart is empty.");
      return;
    }

    if (cart.length !== 1) {
      alert(
        "Marketplace checkout supports one product at a time. Please checkout one product before continuing."
      );
      return;
    }

    try {
      setShippingLoading(true);
      setShippingError("");

      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Please log in before checking delivery options.");
      }

      const item = cart[0];

      if (!receiverAddressCode) {
        throw new Error(
          "Please validate your delivery address before checking delivery options."
        );
      }

      const pickupDate = new Date();
      pickupDate.setDate(pickupDate.getDate() + 1);
      const pickupDateString = pickupDate.toISOString().slice(0, 10);

      const res = await fetch(
        "https://alphabot-1.onrender.com/marketplace/orders/shipping/quote",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            productId: item.id,
            quantity: Number(item.quantity || 1),
            receiverAddressCode,
            pickupDate: pickupDateString,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(
          data.message || "Unable to calculate delivery options."
        );
      }

      const quote = data.data || {};
      const couriers = Array.isArray(quote.couriers)
        ? quote.couriers
        : [];

      setShippingQuotes({
        [item.id]: {
          productId: quote.productId || item.id,
          sellerId: quote.sellerId || null,
          quantity: quote.quantity || Number(item.quantity || 1),
          requestToken: quote.requestToken || null,
          couriers,
        },
      });

      setSelectedCouriers({});

      if (!couriers.length) {
        setShippingError(
          "No delivery options are currently available for this product."
        );
      }
    } catch (error) {
      console.error("MARKETPLACE SHIPPING QUOTE ERROR:", error);
      setShippingError(
        error.message || "Unable to calculate delivery options."
      );
      setShippingQuotes({});
      setSelectedCouriers({});
    } finally {
      setShippingLoading(false);
    }
  };

  const selectCourier = (productId, courier) => {
    setSelectedCouriers((current) => ({
      ...current,
      [productId]: {
        courierId: courier.courierId,
        courierName: courier.courierName,
        courierImage: courier.courierImage,
        serviceCode: courier.serviceCode,
        serviceType: courier.serviceType,
        amount: Number(courier.amount || 0),
        currency: courier.currency || "NGN",
        pickupEta: courier.pickupEta || null,
        pickupEtaTime: courier.pickupEtaTime || null,
        deliveryEta: courier.deliveryEta || null,
        deliveryEtaTime: courier.deliveryEtaTime || null,
        deliveryEstimate: courier.deliveryEstimate || null,
        requestToken:
          shippingQuotes[productId]?.requestToken || null,
      },
    }));
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();

    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      !form.phone ||
      !form.address ||
      !form.city ||
      !form.state
    ) {
      alert("Please complete your delivery details first.");
      return;
    }

    if (!cart.length) {
      alert("Your cart is empty.");
      return;
    }

    if (cart.length !== 1) {
      alert(
        "Marketplace checkout supports one product at a time. Please checkout one product before continuing."
      );
      return;
    }

    if (!receiverAddressCode) {
      alert("Please calculate delivery options first.");
      return;
    }

    const item = cart[0];
    const selected = selectedCouriers[item.id];

    if (!selected) {
      alert("Please select a courier before placing your order.");
      return;
    }

    try {
      setPlacingOrder(true);

      const token = localStorage.getItem("token");

      if (!token) {
        alert("Please log in before placing an order.");
        return;
      }

      const quote = shippingQuotes[item.id];

      if (!quote?.requestToken) {
        throw new Error(
          "Delivery quote has expired or is unavailable. Please refresh delivery options."
        );
      }

      const pickupDate = new Date();
      pickupDate.setDate(pickupDate.getDate() + 1);
      const pickupDateString = pickupDate.toISOString().slice(0, 10);

      const res = await fetch(
        "https://alphabot-1.onrender.com/marketplace/orders",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            productId: item.id,
            quantity: Number(item.quantity || 1),
            receiverAddressCode,
            pickupDate: pickupDateString,
            courierId: selected.courierId,
            serviceCode: selected.serviceCode,
            deliveryAddress: {
              name: `${form.firstName.trim()} ${form.lastName.trim()}`.trim(),
              email: form.email,
              phone: form.phone,
              address: form.address,
              city: form.city,
              state: form.state,
              note: form.note || "",
            },
          }),
        }
      );

      const data = await res.json();

      if (!res.ok || !data.order) {
        throw new Error(
          data.message || `Failed to create order for ${item.name}.`
        );
      }

      const createdOrder = data.order;

      const checkoutRes = await fetch(
        "https://alphabot-1.onrender.com/marketplace/orders/checkout",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            orderId: createdOrder._id,
          }),
        }
      );

      const checkoutData = await checkoutRes.json();

      if (!checkoutRes.ok || !checkoutData.checkout) {
        throw new Error(
          checkoutData.message ||
            "Failed to create Marketplace payment checkout."
        );
      }

      const checkout = checkoutData.checkout;

      const finalShippingFee = Number(
        createdOrder.shipping?.quote?.amount || selected.amount || 0
      );

      const finalProtectionFee = 500;
      const finalSubtotal = Number(
        createdOrder.totalAmount || subtotal
      );

      const finalTotal =
        finalSubtotal + finalShippingFee + finalProtectionFee;

      const localOrder = {
        id: `AB-${Date.now()}`,
        items: [item],
        customer: form,
        subtotal: finalSubtotal,
        deliveryFee: finalShippingFee,
        protectionFee: finalProtectionFee,
        total: finalTotal,
        createdAt: new Date().toISOString(),
        status: "Pending",
        marketplaceOrderId: createdOrder._id,
        checkoutId: checkout._id,
      };

      const savedOrders = JSON.parse(
        localStorage.getItem("alphabotMarketplaceOrders") || "[]"
      );

      const updatedOrders = [
        localOrder,
        ...savedOrders.filter(
          (savedOrder) => savedOrder.id !== localOrder.id
        ),
      ];

      localStorage.setItem(
        "alphabotMarketplaceOrders",
        JSON.stringify(updatedOrders)
      );

      localStorage.setItem(
        "alphabotMarketplaceLastOrder",
        JSON.stringify(localOrder)
      );

      const paymentRes = await fetch(
        `https://alphabot-1.onrender.com/marketplace/orders/checkout/${checkout._id}/pay`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const paymentData = await paymentRes.json();

      if (!paymentRes.ok || !paymentData.paymentLink) {
        throw new Error(
          paymentData.message ||
            "Failed to initialize Marketplace payment."
        );
      }

      localStorage.setItem(
        "alphabotMarketplaceActiveCheckout",
        JSON.stringify({
          checkoutId: checkout._id,
          txRef: paymentData.txRef,
          marketplaceOrderId: createdOrder._id,
        })
      );

      window.location.href = paymentData.paymentLink;
    } catch (error) {
      console.error("CREATE MARKETPLACE ORDER ERROR:", error);
      alert(
        error.message || "Unable to place order. Please try again."
      );
    } finally {
      setPlacingOrder(false);
    }
  };

  if (!mounted) {
    return null;
  }

  if (placed) {
    return (
      <main className="min-h-screen bg-zinc-50 dark:bg-[#0b0b0b] text-zinc-950 dark:text-white px-4 py-10">

        <div className="max-w-2xl mx-auto">

          <div className="text-center pt-12">

            <div className="mx-auto w-20 h-20 rounded-full bg-yellow-400 text-black flex items-center justify-center text-4xl">
              ✓
            </div>

            <p className="text-[9px] font-black tracking-[0.2em] uppercase text-yellow-500 mt-6">
              ALPHABOT MARKETPLACE
            </p>

            <h1 className="text-2xl font-black mt-2">
              Order received
            </h1>

            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-3 max-w-sm mx-auto leading-6">
              Your order has been saved successfully. We’ll keep you updated
              as your order progresses.
            </p>

          </div>

          <div className="mt-8 rounded-3xl bg-white dark:bg-[#151515] border border-zinc-200 dark:border-zinc-800 p-5">

            <div className="flex items-center justify-between">

              <div>
                <p className="text-[9px] uppercase tracking-[0.16em] font-black text-zinc-500">
                  ORDER TOTAL
                </p>

                <p className="text-xl font-black mt-1">
                  ₦{total.toLocaleString()}
                </p>
              </div>

              <div className="px-3 py-1.5 rounded-xl bg-yellow-400 text-black text-[9px] font-black">
                PENDING
              </div>

            </div>

          </div>

          <div className="grid grid-cols-2 gap-3 mt-4">

            <Link
              href="/marketplace"
              className="h-12 rounded-2xl bg-white dark:bg-[#151515] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-xs font-black active:scale-95 transition"
            >
              Continue shopping
            </Link>

            <Link
              href="/marketplace/orders"
              className="h-12 rounded-2xl bg-yellow-400 text-black flex items-center justify-center text-xs font-black active:scale-95 transition"
            >
              View orders →
            </Link>

          </div>

        </div>

      </main>
    );
  }

  if (cart.length === 0) {
    return (
      <main className="min-h-screen bg-zinc-50 dark:bg-[#0b0b0b] text-zinc-950 dark:text-white flex items-center justify-center px-5">

        <div className="text-center">

          <div className="text-5xl">
            🛒
          </div>

          <h1 className="text-xl font-black mt-4">
            Your cart is empty
          </h1>

          <p className="text-xs text-zinc-500 mt-2">
            Add something to your cart before checking out.
          </p>

          <Link
            href="/marketplace"
            className="inline-flex mt-5 bg-yellow-400 text-black px-5 py-3 rounded-xl text-xs font-black"
          >
            Browse Marketplace
          </Link>

        </div>

      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-50 dark:bg-[#0b0b0b] text-zinc-950 dark:text-white pb-12">

      <header className="sticky top-0 z-40 bg-zinc-50/90 dark:bg-[#0b0b0b]/90 backdrop-blur-xl border-b border-zinc-200 dark:border-zinc-800">

        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-3">

          <Link
            href="/marketplace/cart"
            className="w-9 h-9 rounded-xl bg-white dark:bg-[#151515] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center active:scale-95 transition"
          >
            ←
          </Link>

          <div>
            <p className="text-[8px] font-black tracking-[0.18em] uppercase text-yellow-500">
              ALPHABOT
            </p>

            <h1 className="font-black text-sm">
              Checkout
            </h1>
          </div>

        </div>

      </header>

      <div className="max-w-2xl mx-auto px-4">

        {/* PROGRESS */}

        <div className="flex items-center gap-2 mt-5">

          <div className="h-1.5 flex-1 rounded-full bg-yellow-400" />

          <div className="h-1.5 flex-1 rounded-full bg-yellow-400" />

          <div className="h-1.5 flex-1 rounded-full bg-yellow-400" />

        </div>

        <p className="text-[9px] text-zinc-500 mt-2 text-right font-bold">
          Checkout
        </p>


        {/* DELIVERY DETAILS */}

        <section className="mt-6">

          <div className="mb-3">

            <p className="text-[9px] font-black tracking-[0.18em] uppercase text-yellow-500">
              DELIVERY
            </p>

            <h2 className="text-lg font-black">
              Delivery details
            </h2>

          </div>

          <form onSubmit={handlePlaceOrder}>

            <div className="rounded-3xl bg-white dark:bg-[#151515] border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">

              <div className="grid grid-cols-2 gap-3">

                <div>

                  <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wide">
                    First name
                  </label>

                  <input
                    value={form.firstName}
                    onChange={(e) => updateField("firstName", e.target.value)}
                    placeholder="First name"
                    autoComplete="given-name"
                    className="mt-2 w-full h-12 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-4 text-sm outline-none focus:border-yellow-400 transition"
                  />

                </div>

                <div>

                  <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wide">
                    Last name
                  </label>

                  <input
                    value={form.lastName}
                    onChange={(e) => updateField("lastName", e.target.value)}
                    placeholder="Last name"
                    autoComplete="family-name"
                    className="mt-2 w-full h-12 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-4 text-sm outline-none focus:border-yellow-400 transition"
                  />

                </div>

              </div>

              <div>

                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wide">
                  Email address
                </label>

                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="you@example.com"
                  className="mt-2 w-full h-12 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-4 text-sm outline-none focus:border-yellow-400 transition"
                />

              </div>

              <div>

                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wide">
                  Phone number
                </label>

                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                  placeholder="08012345678"
                  className="mt-2 w-full h-12 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-4 text-sm outline-none focus:border-yellow-400 transition"
                />

              </div>

              <div>

                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wide">
                  Delivery address
                </label>

                <textarea
                  value={form.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  placeholder="House number and street address"
                  rows={3}
                  className="mt-2 w-full rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-4 py-3 text-sm outline-none focus:border-yellow-400 transition resize-none"
                />

              </div>

              <div>

                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wide">
                  City
                </label>

                <input
                  value={form.city}
                  onChange={(e) => updateField("city", e.target.value)}
                  placeholder="e.g. Lagos"
                  className="mt-2 w-full h-12 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-4 text-sm outline-none focus:border-yellow-400 transition"
                />

              </div>

              <div>

                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wide">
                  State
                </label>

                <input
                  value={form.state}
                  onChange={(e) => updateField("state", e.target.value)}
                  placeholder="e.g. Ondo"
                  className="mt-2 w-full h-12 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-4 text-sm outline-none focus:border-yellow-400 transition"
                />

              </div>

              <div>

                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-wide">
                  Delivery note
                  <span className="text-zinc-400 font-normal ml-1">
                    Optional
                  </span>
                </label>

                <textarea
                  value={form.note}
                  onChange={(e) => updateField("note", e.target.value)}
                  placeholder="Landmark or delivery instructions (optional)"
                  rows={2}
                  className="mt-2 w-full rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-4 py-3 text-sm outline-none focus:border-yellow-400 transition resize-none"
                />

              </div>

            </div>


            {/* SHIPPING OPTIONS */}

            <section className="mt-6">

              <div className="mb-3">

                <p className="text-[9px] font-black tracking-[0.18em] uppercase text-yellow-500">
                  DELIVERY OPTIONS
                </p>

                <h2 className="text-lg font-black">
                  Choose your delivery
                </h2>

                <p className="text-[10px] text-zinc-500 mt-1">
                  We’ll compare available couriers for your delivery address.
                </p>

              </div>

              <div className="rounded-3xl bg-white dark:bg-[#151515] border border-zinc-200 dark:border-zinc-800 p-4">

                <button
                  type="button"
                  onClick={getShippingRates}
                  disabled={shippingLoading}
                  className="w-full h-12 rounded-xl bg-yellow-400 text-black font-black text-xs active:scale-[0.98] transition disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {shippingLoading
                    ? "Checking delivery options..."
                    : receiverAddressCode
                      ? "Refresh delivery options"
                      : "Get delivery options"}
                </button>

                {shippingError && (
                  <div className="mt-3 rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 p-3">
                    <p className="text-[10px] font-bold text-red-600 dark:text-red-400">
                      {shippingError}
                    </p>
                  </div>
                )}

                {receiverAddressCode && !shippingLoading && !shippingError && (
                  <div className="mt-3 rounded-xl bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900/40 p-3">
                    <p className="text-[10px] font-bold text-green-700 dark:text-green-400">
                      Delivery address verified. Select a courier below.
                    </p>
                  </div>
                )}

                {cart.length > 0 && Object.keys(shippingQuotes).length > 0 && (
                  <div className="mt-5 space-y-5">

                    {cart.map((item) => {
                      const quote = shippingQuotes[item.id];
                      const couriers = quote?.couriers || [];
                      const selected = selectedCouriers[item.id];

                      return (
                        <div key={item.id}>

                          <div className="flex items-center justify-between gap-3 mb-3">

                            <div className="min-w-0">
                              <p className="text-xs font-black truncate">
                                {item.name}
                              </p>

                              <p className="text-[9px] text-zinc-500 mt-1">
                                Qty: {item.quantity || 1}
                              </p>
                            </div>

                            {selected && (
                              <p className="text-[10px] font-black text-yellow-600 dark:text-yellow-400 shrink-0">
                                ₦{Number(selected.amount || 0).toLocaleString()}
                              </p>
                            )}

                          </div>

                          {couriers.length > 0 ? (
                            <div className="space-y-2">

                              {couriers.map((courier) => {

                                const isSelected =
                                  selected &&
                                  String(selected.courierId) === String(courier.courierId) &&
                                  String(selected.serviceCode) === String(courier.serviceCode);

                                return (
                                  <button
                                    key={`${courier.courierId}-${courier.serviceCode}`}
                                    type="button"
                                    onClick={() => selectCourier(item.id, courier)}
                                    className={`w-full text-left rounded-2xl border p-3 transition active:scale-[0.99] ${
                                      isSelected
                                        ? "border-yellow-400 bg-yellow-50 dark:bg-yellow-950/20"
                                        : "border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900"
                                    }`}
                                  >

                                    <div className="flex items-center gap-3">

                                      <div className="w-9 h-9 shrink-0 rounded-xl bg-white dark:bg-[#151515] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center overflow-hidden">

                                        {courier.courierImage ? (
                                          <img
                                            src={courier.courierImage}
                                            alt=""
                                            className="w-full h-full object-contain p-1"
                                          />
                                        ) : (
                                          <span className="text-sm">
                                            🚚
                                          </span>
                                        )}

                                      </div>

                                      <div className="min-w-0 flex-1">

                                        <p className="text-xs font-black truncate">
                                          {courier.courierName || "Courier"}
                                        </p>

                                        <p className="text-[9px] text-zinc-500 mt-1">
                                          {courier.serviceType || "Delivery"}
                                          {courier.deliveryEta
                                            ? ` · ${courier.deliveryEta}`
                                            : ""}
                                        </p>

                                        {courier.deliveryEstimate && (
                                          <div className="mt-2 space-y-0.5">
                                            <p className="text-[9px] font-bold text-zinc-600 dark:text-zinc-300">
                                              Preparation:{" "}
                                              {courier.deliveryEstimate.alphaBotFromDays}–{courier.deliveryEstimate.alphaBotToDays} days
                                            </p>

                                            {formatDeliveryWindow(
                                              courier.deliveryEstimate
                                            ) && (
                                              <p className="text-[10px] font-black text-yellow-600 dark:text-yellow-400">
                                                Estimated delivery:{" "}
                                                {formatDeliveryWindow(
                                                  courier.deliveryEstimate
                                                )}
                                              </p>
                                            )}
                                          </div>
                                        )}

                                      </div>

                                      <div className="text-right shrink-0">

                                        <p className="text-xs font-black">
                                          ₦{Number(courier.amount || 0).toLocaleString()}
                                        </p>

                                        {isSelected && (
                                          <p className="text-[8px] font-black text-yellow-600 dark:text-yellow-400 mt-1">
                                            SELECTED ✓
                                          </p>
                                        )}

                                      </div>

                                    </div>

                                  </button>
                                );
                              })}

                            </div>
                          ) : (
                            <p className="text-[10px] text-zinc-500">
                              No delivery options are currently available for this product.
                            </p>
                          )}

                        </div>
                      );
                    })}

                  </div>
                )}

              </div>

            </section>


            {/* ORDER SUMMARY */}

            <section className="mt-6">

              <div className="mb-3">

                <p className="text-[9px] font-black tracking-[0.18em] uppercase text-yellow-500">
                  YOUR ORDER
                </p>

                <h2 className="text-lg font-black">
                  Order summary
                </h2>

              </div>

              <div className="rounded-3xl bg-white dark:bg-[#151515] border border-zinc-200 dark:border-zinc-800 p-4">

                <div className="space-y-4">

                  {cart.map((item) => (

                    <div
                      key={item.id}
                      className="flex items-center gap-3"
                    >

                      <div className="w-14 h-14 shrink-0 rounded-xl bg-zinc-100 dark:bg-zinc-900 overflow-hidden">

                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xl">
                            📦
                          </div>
                        )}

                      </div>

                      <div className="min-w-0 flex-1">

                        <p className="text-xs font-black truncate">
                          {item.name}
                        </p>

                        <p className="text-[10px] text-zinc-500 mt-1">
                          Qty: {item.quantity || 1}
                        </p>

                      </div>

                      <p className="text-xs font-black">
                        ₦{(
                          Number(item.price || 0) *
                          Number(item.quantity || 1)
                        ).toLocaleString()}
                      </p>

                    </div>

                  ))}

                </div>

                <div className="h-px bg-zinc-200 dark:bg-zinc-800 my-5" />

                <div className="space-y-3 text-xs">

                  <div className="flex justify-between">
                    <span className="text-zinc-500">
                      Subtotal
                    </span>

                    <span className="font-bold">
                      ₦{subtotal.toLocaleString()}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-zinc-500">
                      Delivery
                    </span>

                    <span className="font-bold">
                      ₦{deliveryFee.toLocaleString()}
                    </span>
                  </div>

                  {protectionFee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-zinc-500">
                        Buyer Protection Fee
                      </span>

                      <span className="font-bold">
                        ₦{protectionFee.toLocaleString()}
                      </span>
                    </div>
                  )}

                  <div className="h-px bg-zinc-200 dark:bg-zinc-800" />

                  <div className="flex justify-between items-center">

                    <span className="font-black">
                      Total
                    </span>

                    <span className="text-lg font-black">
                      ₦{total.toLocaleString()}
                    </span>

                  </div>

                </div>

              </div>

            </section>


            {/* PAYMENT */}

            <section className="mt-6">

              <div className="mb-3">

                <p className="text-[9px] font-black tracking-[0.18em] uppercase text-yellow-500">
                  PAYMENT
                </p>

                <h2 className="text-lg font-black">
                  Payment method
                </h2>

              </div>

              <div className="rounded-2xl bg-white dark:bg-[#151515] border border-yellow-400 p-4">

                <div className="flex items-center gap-3">

                  <div className="w-10 h-10 rounded-xl bg-yellow-400 text-black flex items-center justify-center">
                    💳
                  </div>

                  <div className="flex-1">

                    <p className="text-xs font-black">
                      AlphaBot Wallet
                    </p>

                    <p className="text-[10px] text-zinc-500 mt-1">
                      Payment integration coming next
                    </p>

                  </div>

                  <div className="w-5 h-5 rounded-full bg-yellow-400 flex items-center justify-center text-black text-[10px]">
                    ✓
                  </div>

                </div>

              </div>

            </section>


            {/* PLACE ORDER */}

            <button
              type="submit"
              disabled={placingOrder}
              className="w-full h-14 mt-7 rounded-2xl bg-yellow-400 text-black font-black text-sm active:scale-[0.98] transition shadow-lg shadow-yellow-400/10 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {placingOrder ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  Initializing payment...
                </span>
              ) : (
                `Place order · ₦${total.toLocaleString()}`
              )}
            </button>

            <p className="text-[9px] text-center text-zinc-500 mt-3 leading-5">
              By placing this order, you agree to AlphaBot Marketplace
              terms and seller policies.
            </p>

          </form>

        </section>

      </div>

    </main>
  );
}
