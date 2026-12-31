import {useEffect} from 'react';

export function useVisibleRefresh(refresh:()=>void,interval?:number,onReturn=refresh) {
  useEffect(()=>{
    let active=true;
    const poll=()=>{if(active && !document.hidden)refresh();};
    const returned=()=>{if(active && !document.hidden)onReturn();};
    const resume=()=>{active=true;returned();};
    const restore=(event:PageTransitionEvent)=>{if(event.persisted)resume();};
    const pause=()=>{active=false;};
    const tg=window.Telegram?.WebApp;
    const handle=interval?window.setInterval(poll,interval):undefined;
    document.addEventListener('visibilitychange',returned);
    window.addEventListener('focus',returned);
    window.addEventListener('pageshow',restore);
    tg?.onEvent?.('activated',resume);
    tg?.onEvent?.('deactivated',pause);
    return ()=>{
      window.clearInterval(handle);
      document.removeEventListener('visibilitychange',returned);
      window.removeEventListener('focus',returned);
      window.removeEventListener('pageshow',restore);
      tg?.offEvent?.('activated',resume);
      tg?.offEvent?.('deactivated',pause);
    };
  },[refresh,interval,onReturn]);
}
