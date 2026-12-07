#include "kifa.h"
#include <math.h>
#include <stdlib.h>
static int row(const double *p,size_t n){
 double sum=0;for(size_t i=0;i<n;i++){if(!isfinite(p[i])||p[i]<0||p[i]>1)return 0;sum+=p[i];}return fabs(sum-1)<=1e-10;
}
static double lp(double x){return x==0?-INFINITY:log(x);}
static double em(const double *b,size_t k,size_t j,int32_t o){return o==-1?0:lp(b[j*k+(size_t)o]);}
int kifa_map_v1(size_t m,size_t k,const double *pi,const double *a,const double *b,size_t n,const int32_t *obs,int32_t *out,double *cost){
 if(!m||!k||!pi||!a||!b||!cost||(n&&(!obs||!out)))return KIFA_INVALID;
 if(m>64||k>256||n>16384||n*m>1048576||3*n*m*m>50000000)return KIFA_LIMIT;
 if(!row(pi,m))return KIFA_INVALID;
 for(size_t i=0;i<m;i++)if(!row(a+i*m,m)||!row(b+i*k,k))return KIFA_INVALID;
 for(size_t t=0;t<n;t++)if(obs[t]<-1||(obs[t]>=0&&(size_t)obs[t]>=k))return KIFA_INVALID;
 if(!n){*cost=0;return KIFA_OK;}
 uint8_t *ptr=malloc(n*m);if(!ptr)return KIFA_NOMEM;
 double v[64],next[64];for(size_t j=0;j<m;j++)v[j]=lp(pi[j])+em(b,k,j,obs[0]);
 for(size_t t=1;t<n;t++){for(size_t j=0;j<m;j++){double best=-INFINITY;size_t p=0;
  for(size_t i=0;i<m;i++){double q=v[i]+lp(a[i*m+j]);if(q>best){best=q;p=i;}}
  ptr[t*m+j]=(uint8_t)p;next[j]=best+em(b,k,j,obs[t]);}
  for(size_t j=0;j<m;j++)v[j]=next[j];}
 size_t j=0;for(size_t i=1;i<m;i++)if(v[i]>v[j])j=i;
 if(!isfinite(v[j])){free(ptr);return KIFA_NO_PATH;}
 *cost=-v[j];out[n-1]=(int32_t)j;for(size_t t=n-1;t>0;t--){j=ptr[t*m+j];out[t-1]=(int32_t)j;}
 free(ptr);return KIFA_OK;
}
