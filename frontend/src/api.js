export async function request(path,options={}){
  const {body,token,method}=options;
  const response=await fetch('/api'+path,{method:method??(body===undefined?'GET':'POST'),
    headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},
    body:body===undefined?undefined:JSON.stringify(body)});
  if(response.status===204) return null;
  const data=await response.json().catch(()=>({}));
  if(!response.ok){
    const error=new Error(data.error||'The server could not complete this request.');
    error.status=response.status;
    throw error;
  }
  return data;
}
