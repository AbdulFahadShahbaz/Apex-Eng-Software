"use client";
import { useEffect, useState } from "react";
import { useERP } from "./ERPContext";
import LoginPanel from "./LoginPanel";
import { Button, useDropdownSearch } from "./UI";
import { AccountForm, ItemForm, PartyForm, RackForm, StockActionForm } from "./forms/CommonForms";
import { BankTransferForm, BOMForm, ExpenseCategoryForm, ExpenseForm, PaymentForm, PendingOrderForm, ProductionForm, PurchaseForm, SaleForm, ServicePurchaseForm, UserForm } from "./forms/TransactionForms";
import { BOMScreen, ItemsStockScreen, PartiesScreen, RawMaterialsScreen } from "./screens/Masters";
import { DashboardScreen, PendingOrdersScreen, ProductionScreen, PurchasesScreen, SalesScreen } from "./screens/Operations";
import { CashBankScreen, ExpensesScreen, ReportsScreen, SettingsScreen } from "./screens/Finance";
import LedgersScreen from "./screens/Ledgers";

const pages=[["Dashboard","D","view"],["Raw materials","W","stock"],["Suppliers","V","parties"],["BOM","B","bom"],["Production","M","production"],["Purchases","P","purchases"],["Items & stock","I","stock"],["Customers","C","parties"],["Sales & invoices","S","sales"],["Pending orders","O","sales"],["Cash & bank","K","accounts"],["Ledger","L","ledgers"],["Expenses","E","expenses"],["Reports","R","reports"],["Settings & backup","G","all"]];

export default function AppShell(){
 useDropdownSearch();
 const {ready,user,logout,can,saving,syncError,connection,pendingSync}=useERP();
 const [page,setPage]=useState("Dashboard"),[modal,setModal]=useState(""),[theme,setTheme]=useState("light"),[ledgerParty,setLedgerParty]=useState(""),[ledgerNature,setLedgerNature]=useState("Customer"),[mobileNavOpen,setMobileNavOpen]=useState(false);
 useEffect(()=>{const saved=localStorage.getItem("apex-erp-theme");if(saved)setTheme(saved)},[]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem("apex-erp-theme",theme)},[theme]);
 useEffect(()=>{if(!mobileNavOpen)return;const previous=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=previous}},[mobileNavOpen]);
 if(!ready)return <div className="loading">Loading Apex Engineering ERP…</div>;
 if(!user)return <LoginPanel/>;
 const navigate=next=>{setPage(next);setMobileNavOpen(false)};
 const goLedger=(id,nature="Customer")=>{setLedgerParty(id);setLedgerNature(nature);setPage("Ledger");setMobileNavOpen(false)};
 const visible=pages.filter(([, ,permission])=>can(permission));
 return <div className="app-shell">
  <aside className={`sidebar ${mobileNavOpen?"mobile-open":""}`} aria-label="Main navigation">
   <div className="brand"><span>AE</span><div><strong>APEX</strong><small>ENGINEERING ERP</small></div><button className="mobile-nav-close" type="button" aria-label="Close navigation" onClick={()=>setMobileNavOpen(false)}>×</button></div>
   <nav>{visible.map(([name,icon])=><button key={name} className={page===name?"active":""} onClick={()=>navigate(name)}><i>{icon}</i><span>{name}</span></button>)}</nav>
   <footer><button onClick={()=>setTheme(theme==="light"?"dark":"light")}>{theme==="light"?"Switch to dark":"Switch to light"}</button><div><span>{user.name?.slice(0,2).toUpperCase()}</span><section><b>{user.name}</b><small>{user.role} · <button className="logout-link" onClick={logout}>Sign out</button></small></section></div></footer>
  </aside>
  <button className={`mobile-nav-backdrop ${mobileNavOpen?"visible":""}`} type="button" aria-label="Close navigation" onClick={()=>setMobileNavOpen(false)}/>
  <main>
   <header className="topbar"><div className="topbar-identity"><button className="mobile-nav-toggle" type="button" aria-label="Open navigation" aria-expanded={mobileNavOpen} onClick={()=>setMobileNavOpen(true)}><span/><span/><span/></button><div><p>APEX ENGINEERING · <span role="status" aria-live="polite">{connection==="offline"?(pendingSync?"OFFLINE · CHANGES SAVED LOCALLY":"OFFLINE"):saving?"SYNCING…":syncError?"SYNC ATTENTION":pendingSync?"WAITING TO SYNC":connection==="checking"?"CONNECTING…":"SYNCED"}</span></p><b>{page}</b></div></div><div className="topbar-actions">{can("accounts")&&<Button variant="outline" onClick={()=>setModal("payment")}>Receipt / payment</Button>}{can("sales")&&<Button onClick={()=>setModal("sale")}>+ Sales invoice</Button>}</div></header>
   {syncError&&<div className="sync-error">{syncError}</div>}
   <section className="content">{page==="Dashboard"&&<DashboardScreen open={setModal} navigate={navigate}/>} {page==="Customers"&&<PartiesScreen kind="Customer" open={setModal} goLedger={goLedger}/>} {page==="Suppliers"&&<PartiesScreen kind="Supplier" open={setModal} goLedger={goLedger}/>} {page==="Raw materials"&&<RawMaterialsScreen open={setModal}/>} {page==="BOM"&&<BOMScreen open={setModal}/>} {page==="Production"&&<ProductionScreen open={setModal}/>} {page==="Purchases"&&<PurchasesScreen open={setModal}/>} {page==="Items & stock"&&<ItemsStockScreen open={setModal}/>} {page==="Sales & invoices"&&<SalesScreen open={setModal}/>} {page==="Pending orders"&&<PendingOrdersScreen open={setModal}/>} {page==="Cash & bank"&&<CashBankScreen open={setModal}/>} {page==="Ledger"&&<LedgersScreen initialPartyId={ledgerParty} initialNature={ledgerNature} clearInitial={()=>setLedgerParty("")}/>} {page==="Expenses"&&<ExpensesScreen open={setModal}/>} {page==="Reports"&&<ReportsScreen/>} {page==="Settings & backup"&&<SettingsScreen open={setModal}/>}</section>
  </main>
  <nav className="mobile-bottom-nav" aria-label="Mobile shortcuts">
   {[["Dashboard","D"],["Sales & invoices","S"],["Items & stock","I"],["Ledger","L"]].map(([name,icon])=><button type="button" key={name} className={page===name?"active":""} onClick={()=>navigate(name)}><i>{icon}</i><span>{name==="Sales & invoices"?"Sales":name==="Items & stock"?"Stock":name}</span></button>)}
   <button type="button" className={!["Dashboard","Sales & invoices","Items & stock","Ledger"].includes(page)?"active":""} onClick={()=>setMobileNavOpen(true)}><i>•••</i><span>More</span></button>
  </nav>
  <Modals modal={modal} close={()=>setModal("")}/>
 </div>;
}

function Modals({modal,close}){return <>{modal==="item"&&<ItemForm close={close}/>} {modal==="rawItem"&&<ItemForm close={close} defaultType="Raw Material"/>} {modal==="customer"&&<PartyForm close={close} defaultType="Customer"/>} {modal==="supplier"&&<PartyForm close={close} defaultType="Supplier"/>} {modal==="party"&&<PartyForm close={close}/>} {modal==="rack"&&<RackForm close={close}/>} {modal==="account"&&<AccountForm close={close}/>} {modal==="adjustment"&&<StockActionForm close={close} itemScope="items"/>} {modal==="rawAdjustment"&&<StockActionForm close={close} itemScope="raw"/>} {modal==="transfer"&&<StockActionForm close={close} mode="transfer"/>} {modal==="bankTransfer"&&<BankTransferForm close={close}/>} {modal==="bom"&&<BOMForm close={close}/>} {modal==="production"&&<ProductionForm close={close}/>} {modal==="purchase"&&<PurchaseForm close={close}/>} {modal==="servicePurchase"&&<ServicePurchaseForm close={close}/>} {modal==="sale"&&<SaleForm close={close}/>} {modal==="pendingOrder"&&<PendingOrderForm close={close}/>} {modal==="payment"&&<PaymentForm close={close}/>} {modal==="expenseCategory"&&<ExpenseCategoryForm close={close}/>} {modal==="expense"&&<ExpenseForm close={close}/>} {modal==="user"&&<UserForm close={close}/>}</>}
