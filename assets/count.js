/* Anonymous page counter: no cookies, no storage, no personal data.
   Sends one increment per page view to the Abacus counting API. */
(function(){try{
  if(['andreamatranga.github.io','www.andreamatranga.net','andreamatranga.net'].indexOf(location.hostname)<0)return;
  if(navigator.webdriver)return;
  if(navigator.doNotTrack==='1'||window.doNotTrack==='1'||navigator.globalPrivacyControl)return;
  var p=location.pathname.replace(/\/index\.html$/,'/').replace(/\.html$/,'').replace(/^\/+|\/+$/g,'').replace(/\//g,'.')||'home';
  p=p.replace(/[^A-Za-z0-9_.-]/g,'-').slice(0,48);
  var d=new Date(),m=d.getUTCFullYear()+'-'+('0'+(d.getUTCMonth()+1)).slice(-2);
  var r='direct';try{var rh=document.referrer?new URL(document.referrer).hostname:'';
    if(rh===location.hostname)r='internal';else if(rh){var cats=[['google','google'],['bing','bing'],['duckduckgo','duckduckgo'],['linkedin','linkedin'],['lnkd.in','linkedin'],['t.co','x'],['twitter','x'],['x.com','x'],['facebook','facebook'],['bsky','bluesky'],['reddit','reddit'],['econjobmarket','econjobmarket'],['github','github'],['chatgpt','ai'],['openai','ai'],['claude','ai'],['perplexity','ai']];
      r='other';for(var i=0;i<cats.length;i++){if(rh.indexOf(cats[i][0])>=0){r=cats[i][1];break;}}}}catch(e){}
  var b='https://abacus.jasoncameron.dev/hit/andreamatranga.github.io/';
  [p,p+'.'+m,'all.'+m,'ref.'+r+'.'+m].forEach(function(k){
    fetch(b+k,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true}).catch(function(){});});
}catch(e){}})();
