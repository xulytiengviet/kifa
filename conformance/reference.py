"""Independent exhaustive finite-state oracle and KTF1 decoder; stdlib only."""
import itertools,json,math,sys,ctypes as C
def decode(h):
    b=bytes.fromhex(h);assert b[:4]==b'KTF1';mode=b[4];n=int.from_bytes(b[5:9],'big');d=int.from_bytes(b[9:13],'big');offset=13;codes={}
    if mode:
        count=b[13];offset=14+2*count;entries=sorted((b[i+1],b[i]) for i in range(14,offset,2));code=0;prev=0
        for length,sym in entries:
            code*=3**(length-prev);v=code;digits=[]
            for _ in range(length):digits.append(v%3);v//=3
            assert v==0;codes[tuple(reversed(digits))]=sym;code+=1;prev=length
    digits=[(v//p)%3 for v in b[offset:] for p in (81,27,9,3,1)][:d]
    if not mode:return [x-1 for x in digits]
    out=[];prefix=[]
    for v in digits:
        prefix.append(v)
        if tuple(prefix) in codes:
            s=codes[tuple(prefix)];out.extend([s//9-1,s//3%3-1,s%3-1]);prefix=[]
    assert not prefix and all(x==-1 for x in out[n:]);return out[:n]
def main():
    data=json.load(sys.stdin)
    native=None
    if len(sys.argv)>1:
        native=C.CDLL(sys.argv[1]).kifa_map_v1
        native.argtypes=[C.c_size_t,C.c_size_t,C.POINTER(C.c_double),C.POINTER(C.c_double),C.POINTER(C.c_double),C.c_size_t,C.POINTER(C.c_int32),C.POINTER(C.c_int32),C.POINTER(C.c_double)]
        native.restype=C.c_int
    for c in data['cases']:
        model,o=c['model'],c['o'];m=len(model['initial']);paths=[]
        for s in itertools.product(range(m),repeat=len(o)):
            p=1.
            for t,j in enumerate(s):
                p*=model['initial'][j] if not t else model['transition'][s[t-1]][j]
                if o[t] is not None:p*=model['emission'][j][o[t]]
            paths.append((p,s))
        z=sum(p for p,_ in paths);pmax=max(p for p,_ in paths);found=tuple(c['map']['states'])
        assert math.isclose(dict((s,p) for p,s in paths)[found],pmax,rel_tol=1e-10)
        if native:
            k=len(model['emission'][0]);n=len(o)
            dbl=lambda a:(C.c_double*len(a))(*a)
            obs=(C.c_int32*n)(*[-1 if x is None else x for x in o]);out=(C.c_int32*n)();cost=C.c_double()
            assert native(m,k,dbl(model['initial']),dbl(sum(model['transition'],[])),dbl(sum(model['emission'],[])),n,obs,out,C.byref(cost))==0
            assert math.isclose(dict((s,p) for p,s in paths)[tuple(out)],pmax,rel_tol=1e-10)
            assert abs(cost.value+math.log(pmax))<1e-10
        for name in ['map','posterior']:
            r=c[name];assert abs(r['logLikelihood']-math.log(z))<1e-10
            for t,p in enumerate(r['posterior']):
                for j,x in enumerate(p):assert abs(x-sum(v for v,s in paths if s[t]==j)/z)<1e-10
                if name=='posterior':assert abs(p[r['states'][t]]-max(p))<1e-10
    for f in data['frames']:assert decode(f['hex'])==f['x']
    print(f"CONFORMANCE PASS: {len(data['cases'])} exhaustive finite-state cases; {len(data['frames'])} JS/Python KTF1 vectors; C MAP {len(data[\'cases\']) if native else 0} cases.")
if __name__=='__main__':main()
