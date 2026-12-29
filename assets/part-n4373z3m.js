var t=new Map;function R(e,n){return t.set(n,[...t.get(n)??[],e]),{sample:!0,value:e,need:n}}var Sn=(e)=>typeof e==="object"&&e!==null&&e.sample===!0,pt=(e)=>Sn(e)?e.value:e;
export{R,Sn,pt};
