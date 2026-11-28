// Vercel catch-all rewrites can retain `path` in addition to `endpoint`.
// These are routing metadata, never upstream URLs or operation parameters.
export function publicVenueQuery(url, route, allowed) {
  const params=new URL(url,'https://cofferhouse.invalid').searchParams;
  for(const key of ['endpoint','path']){
    const values=params.getAll(key);
    if(values.some(value=>value.replace(/^\/api\//,'').replace(/^\//,'')!==route))throw Error('Mismatched routing metadata');
    params.delete(key);
  }
  if([...params.keys()].some(key=>!allowed.includes(key)||params.getAll(key).length!==1))throw Error('Invalid public query');
  return params;
}
