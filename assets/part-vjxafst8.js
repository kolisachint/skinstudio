var t=new Map;function S(e,n){return t.set(n,[...t.get(n)??[],e]),{sample:!0,value:e,need:n}}var ft=(e)=>typeof e==="object"&&e!==null&&e.sample===!0,Oe=(e)=>ft(e)?e.value:e;
export{S,ft,Oe};
