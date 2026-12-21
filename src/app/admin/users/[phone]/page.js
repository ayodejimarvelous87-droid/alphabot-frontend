"use client";

import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import Toast from "@/components/Toast";

export default function AdminUserDetails(){

const params = useParams();

const phone = decodeURIComponent(params.phone);





const [data,setData] = useState(null);
const [message,setMessage] = useState("");
const [toast,setToast] = useState("");
const [amount,setAmount] = useState("");

const [coinAmount,setCoinAmount] = useState("");
const [coinReason,setCoinReason] = useState("");
const [coinAction,setCoinAction] = useState(false);




useEffect(()=>{

const load = async()=>{

const token = localStorage.getItem("adminToken");

const res = await fetch(
`https://alphabot-1.onrender.com/admin/user/${phone}`,
{
headers:{
Authorization:`Bearer ${token}`
}
}
);


const result = await res.json();


if(res.ok){

setData(result);

}else{

setMessage(`HTTP ${res.status}: ${JSON.stringify(result)}`);

}

};


if(phone){
load();
}

},[phone]);






const coinAdjustment = async(action)=>{

const numericAmount = Number(coinAmount);

if(!Number.isFinite(numericAmount) || numericAmount <= 0){
setToast("❌ Enter a valid AB Coin amount");
return;
}

if(numericAmount > 1000000){
setToast("❌ Coin adjustment limit exceeded");
return;
}

if(!confirm(
`${action === "increase" ? "Increase" : "Deduct"} ${numericAmount.toLocaleString()} AB Coins ${action === "increase" ? "for" : "from"} ${phone}?`
)){
return;
}

const token = localStorage.getItem("adminToken");

setCoinAction(true);

try{

const res = await fetch(
`https://alphabot-1.onrender.com/admin/user/coins/${phone}`,
{
method:"PUT",
headers:{
"Content-Type":"application/json",
Authorization:`Bearer ${token}`
},
body:JSON.stringify({
action,
amount:numericAmount,
reason:coinReason.trim()
})
}
);

const result = await res.json();

if(!res.ok){
throw new Error(result.message || "Coin adjustment failed");
}

setToast("🪙 " + result.message);

setData({
...data,
user:{
...data.user,
abCoins:result.result.balanceAfter
},
abCoinTransactions:[
{
phone,
type:"admin_adjustment",
coins:result.result.coinsAdjusted,
balanceBefore:result.result.balanceBefore,
balanceAfter:result.result.balanceAfter,
description:coinReason.trim() ||
(
action === "increase"
? "Admin increased AB Coins"
: "Admin deducted AB Coins"
),
createdAt:new Date().toISOString()
},
...(data.abCoinTransactions || [])
]
});

setCoinAmount("");
setCoinReason("");

}catch(error){

setToast("❌ " + error.message);

}finally{

setCoinAction(false);

}

};


const walletAction = async(type)=>{


      
const token = localStorage.getItem("adminToken");

const res = await fetch(
`https://alphabot-1.onrender.com/admin/wallet/${type}`,
{
method:"POST",
headers:{
"Content-Type":"application/json",
Authorization:`Bearer ${token}`
},
body:JSON.stringify({
phone,
amount,})
}
);


const result = await res.json();


setToast("✅ " + (result.message || "Done"));


if(result.wallet){

setData({
...data,
wallet:result.wallet
});

}

};



if(message){

return <div className="p-4 md:p-6 space-y-6">{message}</div>;

}


if(!data){

return <div className="p-4 md:p-6 space-y-6">Loading...</div>;

}



const transactions = data.transactions || [];
const orders = data.orders || [];
const withdrawals = data.withdrawals || [];


const totalDeposits = transactions
.filter(tx =>
tx.type === "fund" &&
tx.direction === "credit" &&
tx.status === "successful"
)
.reduce(
(sum,tx)=>sum + Number(tx.amount || 0),
0
);


const spendingTypes = new Set([
"purchase",
"airtime",
"data",
"airtime_cash",
"electricity",
"tv",
"betting",
"exam_pin",
"recharge_pin",
"recurring"
]);


const totalSpent = transactions
.filter(tx =>
spendingTypes.has(tx.type) &&
tx.direction === "debit" &&
tx.status === "successful"
)
.reduce(
(sum,tx)=>sum + Number(tx.amount || 0),
0
);


const totalWithdrawn = withdrawals
.filter(item => item.status === "successful")
.reduce(
(sum,item)=>sum + Number(item.amount || 0),
0
);



return(

<div className="p-4 md:p-6 space-y-6">


<h1 className="text-3xl font-bold">
👤 User Profile
</h1>



<div className="border rounded-xl p-5 mt-5">

<h2 className="font-bold text-xl">
Account Information
</h2>

<p>
Name: {data.user.name}
</p>

<p>
Phone: {data.user.phone}
</p>

<p>
Email: {data.user.email || "N/A"}
</p>

<p>
Role: {data.user.role}
</p>

<p>
Status: {data.user.status}
</p>

</div>




<div className="border rounded-xl p-5 mt-5">

<h2 className="font-bold text-xl">
📊 Account Summary
</h2>

<p>
💰 Balance: ₦{Number(data.wallet?.balance || 0).toLocaleString()}
</p>

<p>
⬆️ Total Deposits: ₦{totalDeposits}
</p>

<p>
🛒 Total Spent: ₦{totalSpent}
</p>

<p>
💸 Total Withdrawn: ₦{totalWithdrawn}
</p>

<p>
📜 Transactions: {transactions.length}
</p>

<p>
📦 Orders: {orders.length}
</p>

</div>





<div className="border border-zinc-800 rounded-2xl p-5 mt-5 bg-[#101012]">

<h2 className="font-bold text-xl">
🪙 AB Coins Management
</h2>

<div className="mt-4 p-4 rounded-xl bg-[#18181B] border border-zinc-800">

<p className="text-sm text-zinc-500">
Current AB Coins
</p>

<p className="text-3xl font-black text-yellow-400 mt-1">
{Number(data.user?.abCoins || 0).toLocaleString()}
</p>

</div>


<input
className="bg-[#050505] text-white border border-zinc-800 rounded-xl p-3 block mt-4 w-full"
placeholder="🪙 AB Coins amount"
type="number"
min="1"
value={coinAmount}
onChange={(e)=>setCoinAmount(e.target.value)}
/>


<input
className="bg-[#050505] text-white border border-zinc-800 rounded-xl p-3 block mt-3 w-full"
placeholder="Reason (optional)"
value={coinReason}
onChange={(e)=>setCoinReason(e.target.value)}
maxLength={500}
/>


<div className="flex gap-2 flex-wrap mt-4">

<button
disabled={coinAction}
className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-500 disabled:opacity-50"
onClick={()=>coinAdjustment("increase")}
>
🪙 Increase Coins
</button>


<button
disabled={coinAction}
className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold hover:bg-red-500 disabled:opacity-50"
onClick={()=>coinAdjustment("deduct")}
>
➖ Deduct Coins
</button>

</div>


<div className="mt-6">

<h3 className="font-bold">
📜 AB Coin History
</h3>

{(!data.abCoinTransactions || data.abCoinTransactions.length === 0) ? (

<p className="text-sm text-zinc-500 mt-3">
No AB Coin transactions.
</p>

) : (

<div className="mt-3 space-y-2">

{data.abCoinTransactions.map((item,index)=>(

<div
key={item._id || `${item.createdAt}-${index}`}
className="border border-zinc-800 rounded-xl p-3 bg-[#18181B]"
>

<div className="flex items-center justify-between gap-3">

<span className={`font-bold ${
Number(item.coins) >= 0
? "text-emerald-400"
: "text-red-400"
}`}>
{Number(item.coins) >= 0 ? "+" : ""}
{Number(item.coins || 0).toLocaleString()} coins
</span>

<span className="text-xs text-zinc-500">
{item.type || "transaction"}
</span>

</div>


<p className="text-sm text-zinc-400 mt-1">
{item.description || "No description"}
</p>


<p className="text-xs text-zinc-500 mt-1">
Balance: {Number(item.balanceBefore || 0).toLocaleString()}
→ {Number(item.balanceAfter || 0).toLocaleString()}
</p>


<p className="text-xs text-zinc-600 mt-1">
{item.createdAt
? new Date(item.createdAt).toLocaleString()
: ""}
</p>

</div>

))}

</div>

)}

</div>

</div>


<div className="border rounded-xl p-5 mt-5">

<h2 className="font-bold text-xl">
💰 Wallet Management
</h2>

<p>
Current Balance: ₦{Number(data.wallet?.balance || 0).toLocaleString()}
</p>


<input
className="bg-[#050505] text-white border border-zinc-800 rounded-xl p-2 block mt-3 w-full"
placeholder="💰 Amount (NGN)"
value={amount}
onChange={(e)=>setAmount(e.target.value)}
/>



<button
className="bg-emerald-600 text-white px-4 py-2 mt-3 mr-2 rounded"
onClick={()=>walletAction("add")}
>
Add Funds
</button>


<button
className="bg-red-600 text-white px-4 py-2 mt-3 rounded"
onClick={()=>{
if(confirm("Deduct this amount?")){
walletAction("deduct");
}
}}
>
Deduct Funds
</button>


</div>



<div className="mt-6">

<h2 className="text-xl font-bold">
📜 Transaction History
</h2>


{transactions.length === 0 && (
<p>No transactions</p>
)}


{transactions.map(tx=>(

<div
key={tx._id}
className="bg-[#18181B] border border-zinc-800 rounded-3xl p-4 mt-3"
>

<p>
Type: {tx.type}
</p>

<p>
Amount: ₦{tx.amount}
</p>

<p>
Direction: {tx.direction}
</p>

<p>
Description: {tx.description}
</p>

<p>
Date: {new Date(tx.createdAt).toLocaleString()}
</p>

</div>

))}


</div>






<div className="mt-6">

<h2 className="text-xl font-bold">
📦 Orders History
</h2>


{orders.length===0 && (
<p>No orders</p>
)}


{orders.map(order=>(

<div
key={order._id}
className="bg-[#18181B] border border-zinc-800 rounded-3xl p-4 mt-3"
>

<p>
Product: {order.productName}
</p>

<p>
Amount: ₦{order.amount}
</p>

<p>
Status: {order.status}
</p>

</div>

))}


</div>






<div className="mt-6">

<h2 className="text-xl font-bold">
💸 Withdrawal History
</h2>


{withdrawals.length===0 && (
<p>No withdrawals</p>
)}


{withdrawals.map(item=>(

<div
key={item._id}
className="bg-[#18181B] border border-zinc-800 rounded-3xl p-4 mt-3"
>

<p>
Amount: ₦{item.amount}
</p>

<p>
Bank: {item.bankName}
</p>

<p>
Account: {item.accountNumber}
</p>

<p>
Status: {item.status}
</p>

</div>

))}


</div>



<Toast
message={toast}
onClose={()=>setToast("")}
/>

</div>


);

}

