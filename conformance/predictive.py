"""Independent C transform compared to JS residual vectors."""
import ctypes as C,json,sys
fn=C.CDLL(sys.argv[1]).kifa_predictive_v1
fn.argtypes=[C.POINTER(C.c_uint8),C.c_size_t,C.c_size_t,C.POINTER(C.c_int8),C.POINTER(C.c_int8),C.c_int]
fn.restype=C.c_int
cases=json.load(sys.stdin)
for case in cases:
    m=case['model'];x=case['input'];r=case['residual'];n=len(x)
    model=(C.c_uint8*len(m))(*m);original=(C.c_int8*n)(*x);residual=(C.c_int8*n)();decoded=(C.c_int8*n)()
    assert fn(model,len(m),n,original,residual,0)==0
    assert list(residual)==r
    assert fn(model,len(m),n,residual,decoded,1)==0
    assert list(decoded)==x
print(f'PREDICTIVE CONFORMANCE PASS: {len(cases)} C/JS vectors, three model types.')
