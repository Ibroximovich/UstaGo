import {useEffect} from 'react';

export function useVisibleRefresh(refresh:()=>void,interval?:number) {
  useEffect(()=>{
    let active=true;
    const poll=()=>{if(active && !document.hidden)refresh();};
    const resume=()=>{active=true;poll();};
    const pause=()=>{active=false;};
    const tg=window.Telegram?.WebApp;
    const handle=interval?window.setInterval(poll,interval):undefined;
    document.addEventListener('visibilitychange',poll);
    window.addEventListener('focus',poll);
    tg?.onEvent?.('activated',resume);
    tg?.onEvent?.('deactivated',pause);
    return ()=>{
      window.clearInterval(handle);
      document.removeEventListener('visibilitychange',poll);
      window.removeEventListener('focus',poll);
      tg?.offEvent?.('activated',resume);
      tg?.offEvent?.('deactivated',pause);
    };
  },[refresh,interval]);
}
