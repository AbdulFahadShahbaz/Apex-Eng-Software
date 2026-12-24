"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createEmptyERP, migrateERP } from "../lib/schema";
const ERPContext = createContext(null);
const key = username => `apex-erp-pending:${username}`;

export function ERPProvider({ children }) {
  const [state,setState]=useState(createEmptyERP),[user,setUser]=useState(null),[ready,setReady]=useState(false);
  const [saving,setSaving]=useState(false),[syncError,setSyncError]=useState(""),[connection,setConnection]=useState("checking"),[pendingSync,setPendingSync]=useState(false);
  const stateRef=useRef(state),userRef=useRef(null),versionRef=useRef(0),pendingRef=useRef(null),busyRef=useRef(false),sessionRef=useRef(0);
  const accept=useCallback(data=>{
    const next=migrateERP(data.state); versionRef.current=data.version||0; stateRef.current=next; setState(next);
  },[]);
  const flush=useCallback(async()=>{
    if(!userRef.current||busyRef.current)return;
    if(!navigator.onLine){setConnection("offline");return;}
    busyRef.current=true;
    const session=sessionRef.current,active=()=>session===sessionRef.current;
    try{
      const pending=pendingRef.current;
      if(!pending){
        const response=await fetch("/api/erp",{cache:"no-store",signal:AbortSignal.timeout(10000)});
        const data=await response.json();
        if(!response.ok)throw new Error(data.error||"Unable to load ERP data.");
        if(active()){if(!pendingRef.current){accept(data);setSyncError("");}setConnection("online");}
        return;
      }
      setSaving(true);
      const response=await fetch("/api/erp",{method:"PUT",headers:{"Content-Type":"application/json"},signal:AbortSignal.timeout(15000),body:JSON.stringify({state:pending.state,version:pending.version,permission:pending.permission})});
      let data=await response.json();
      if(!active())return;
      if(response.status===409){
        // A successful request may have lost its response. Recognize an identical server snapshot.
        const latest=await fetch("/api/erp",{cache:"no-store",signal:AbortSignal.timeout(10000)});
        const current=await latest.json();
        if(!latest.ok)throw new Error(current.error||"Unable to check sync.");
        const expected=migrateERP(pending.state); expected.users=[];
        if(JSON.stringify(current.state)!==JSON.stringify(expected)){
          setConnection("online");setSyncError("Sync paused: server data changed on another device. Your local changes are saved. Download a backup from Settings before resolving the conflict.");return;
        }
        data=current;
      }else if(!response.ok)throw new Error(data.error||"Unable to sync changes.");
      versionRef.current=data.version;
      if(pendingRef.current===pending){
        localStorage.removeItem(key(userRef.current.username));pendingRef.current=null;setPendingSync(false);accept(data);
      }else{
        const newer={...pendingRef.current,version:data.version};
        localStorage.setItem(key(userRef.current.username),JSON.stringify(newer));pendingRef.current=newer;
      }
      setConnection("online");setSyncError("");
    }catch(error){
      if(active()){setConnection("offline");setSyncError("");}
    }finally{busyRef.current=false;if(active())setSaving(false);}
  },[accept]);
  const startSession=useCallback(async account=>{
    sessionRef.current+=1;userRef.current=account;setUser(account);
    const stored=localStorage.getItem(key(account.username));
    if(stored){
      const pending=JSON.parse(stored);pendingRef.current=pending;versionRef.current=pending.version;
      stateRef.current=migrateERP(pending.state);setState(stateRef.current);setPendingSync(true);
    }
    await flush();
  },[flush]);
  useEffect(()=>{
    let cancelled=false;
    (async()=>{
      try{const response=await fetch("/api/auth/me",{cache:"no-store"});if(response.ok&&!cancelled)await startSession((await response.json()).user);}
      catch(error){if(!cancelled)setSyncError(error.message);}
      finally{if(!cancelled)setReady(true);}
    })();
    return()=>{cancelled=true;};
  },[startSession]);
  useEffect(()=>{
    const offline=()=>setConnection("offline"),online=()=>{setConnection("checking");flush();};
    if(!navigator.onLine)offline();
    const timer=setInterval(flush,5000);
    window.addEventListener("offline",offline);window.addEventListener("online",online);
    return()=>{clearInterval(timer);window.removeEventListener("offline",offline);window.removeEventListener("online",online);};
  },[flush]);
  const mutate=(operation,permission="all")=>{
    if(!user||(!user.permissions?.includes("all")&&!user.permissions?.includes(permission)))throw new Error("You do not have permission for this action.");
    const next=structuredClone(stateRef.current);next.__actor={id:user.id||"environment-admin",name:user.name,username:user.username,role:user.role};
    const result=operation(next);delete next.__actor;
    const pending={state:next,version:pendingRef.current?.version??versionRef.current,permission};
    // Persist before closing the form; a storage failure leaves the current data intact.
    try{localStorage.setItem(key(user.username),JSON.stringify(pending));}
    catch{throw new Error("Unable to save changes on this device. Free browser storage and try again.");}
    pendingRef.current=pending;setPendingSync(true);stateRef.current=next;setState(next);flush();return result;
  };
  const replace=next=>mutate(s=>Object.assign(s,migrateERP(next)),"all");
  const clear=()=>mutate(s=>{Object.keys(s).forEach(k=>delete s[k]);Object.assign(s,createEmptyERP());},"all");
  const login=async(username,password)=>{
    const response=await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Login failed.");await startSession(data.user);
  };
  const logout=async()=>{
    if(pendingRef.current){setSyncError("Changes are waiting to sync. Keep this session open until syncing completes.");return;}
    const response=await fetch("/api/auth/logout",{method:"POST"});if(!response.ok){setSyncError("Unable to sign out.");return;}
    sessionRef.current+=1;userRef.current=null;setUser(null);const empty=createEmptyERP();stateRef.current=empty;setState(empty);
  };
  const can=permission=>!!user&&(user.permissions?.includes("all")||user.permissions?.includes(permission)||permission==="view");
  return <ERPContext.Provider value={{state,mutate,replace,clear,ready,user,login,logout,can,saving,syncError,connection,pendingSync,checkConnectivity:flush}}>{children}</ERPContext.Provider>;
}
export const useERP=()=>{const context=useContext(ERPContext);if(!context)throw new Error("useERP must be used inside ERPProvider");return context;};
