"""Exact rational solution on the binary64 inputs of a single Euler update."""
import json
import sys
from fractions import Fraction as Q

with open(sys.argv[1], encoding='utf-8-sig') as file:
    data = json.load(file)

n = 27
M, D, s, c, u, v = [[Q(x) for x in data[k]] for k in ('M','D','smooth','constraint','v0','v')]
h = Q(data['h'])
H = [[M[n*i+j] + (h*D[i] if i == j else 0) for j in range(n)] for i in range(n)]
rhs = [h*(s[i]+c[i]) for i in range(n)]
a = [H[i]+[rhs[i]] for i in range(n)]
for j in range(n):
    assert a[j][j] > 0
    for i in range(j+1,n):
        scale = a[i][j]/a[j][j]
        for k in range(j,n+1):
            a[i][k] -= scale*a[j][k]
dv = [Q(0)]*n
for j in reversed(range(n)):
    dv[j] = (a[j][n]-sum(a[j][k]*dv[k] for k in range(j+1,n)))/a[j][j]
assert all(sum(row[k]*dv[k] for k in range(n)) == r for row,r in zip(H,rhs))
gates = [Q(128,2**52)*max(1,abs(x)) for x in v]
err = [abs(v[i]-u[i]-dv[i]) for i in range(n)]
ratios = [x/y for x,y in zip(err,gates)]
print(json.dumps(dict(step=data['step'], sourceSHA256=data['sourceSHA256'], verifiedResidualZero=True,
    maxRatio=float(max(ratios)), previousUpper=data['velocityRatio'], maxError=float(max(err)),
    failedComponents=[i for i in range(n) if ratios[i]>1], passed=max(ratios)<=1,
    ratios=list(map(float,ratios)), worstRatioExact=str(max(ratios)), stepsRun=0),indent=2))
