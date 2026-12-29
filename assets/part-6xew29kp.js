var t=new Map;function P(e,n){return t.set(n,[...t.get(n)??[],e]),{sample:!0,value:e,need:n}}var Gn=(e)=>typeof e==="object"&&e!==null&&e.sample===!0,It=(e)=>Gn(e)?e.value:e;
export{P,Gn,It};
