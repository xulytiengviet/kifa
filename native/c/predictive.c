/* MIT — independent integer implementation of KPM1 residual transform. */
#include "kifa.h"
#include <string.h>
static unsigned best(const unsigned *a){unsigned j=0;for(unsigned i=1;i<3;i++)if(a[i]>a[j])j=i;return j;}
static void scale(const unsigned *a,unsigned *p){unsigned s=a[0]+a[1]+a[2],z=0;for(unsigned i=0;i<3;i++){p[i]=a[i]*1024u/s;z+=p[i];}p[best(a)]+=1024u-z;}
int kifa_predictive_v1(const uint8_t *m,size_t len,size_t n,const int8_t *in,int8_t *out,int inverse){
 if(!m||len<5||memcmp(m,"KPM1",4)||(inverse!=0&&inverse!=1)||(n&&(!in||!out)))return KIFA_INVALID;
 if(n>262144)return KIFA_LIMIT;
 unsigned type=m[4],rows[7][3]={{0}},prior[3]={0},ctx=255;int a=-1,b=-1;
 if(type==0||type==2){if(len!=(type==0?18u:464u))return KIFA_INVALID;for(size_t i=5;i<len;i++)if(m[i]>2)return KIFA_INVALID;}
 else if(type==1){if(len!=47)return KIFA_INVALID;for(unsigned i=0;i<7;i++){unsigned sum=0;for(unsigned j=0;j<3;j++){unsigned k=5+2*(3*i+j);rows[i][j]=256u*m[k]+m[k+1];if(!rows[i][j]||rows[i][j]>1024)return KIFA_INVALID;sum+=rows[i][j];}if(sum!=1024)return KIFA_INVALID;}memcpy(prior,rows[0],sizeof prior);}
 else return KIFA_INVALID;
 for(size_t t=0;t<n;t++){if(in[t]<-1||in[t]>1)return KIFA_INVALID;unsigned pred=0;
 if(type==0){unsigned ix=b<0?0u:a<0?1u+(unsigned)b:4u+3u*(unsigned)a+(unsigned)b;pred=m[5+ix];}
 else if(type==1){unsigned z[3]={0};for(unsigned j=0;j<3;j++)for(unsigned i=0;i<3;i++)z[j]+=prior[i]*rows[4+i][j];pred=best(z);}
 else {int h[25];for(unsigned j=0;j<24;j++){int z=0;for(unsigned i=0;i<4;i++)z+=(int)m[5+16*j+4*i+((ctx>>(6-2*i))&3)]-1;h[j]=(z>0)-(z<0);}h[24]=1;int max=-1000;for(unsigned k=0;k<3;k++){int z=0;for(unsigned j=0;j<25;j++)z+=h[j]*((int)m[389+25*k+j]-1);if(z>max){max=z;pred=k;}}}
 unsigned x=inverse?(pred+(unsigned)(in[t]+1))%3u:(unsigned)(in[t]+1);out[t]=(int8_t)(inverse?(int)x-1:(int)((x+3u-pred)%3u)-1);
 if(type==0){a=b;b=(int)x;}else if(type==1){unsigned z[3],p[3];for(unsigned i=0;i<3;i++)z[i]=prior[i]*rows[4+i][x];scale(z,p);for(unsigned j=0;j<3;j++){z[j]=0;for(unsigned i=0;i<3;i++)z[j]+=p[i]*rows[1+i][j];}scale(z,prior);}else ctx=((ctx&63u)<<2)|x;
 }return KIFA_OK;
}
