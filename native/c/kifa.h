/* MIT, Long Ngo. KiFa C ABI 0.5 RC, discrete first-order MAP only. */
#ifndef KIFA_H
#define KIFA_H
#include <stddef.h>
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
enum kifa_status {KIFA_OK=0,KIFA_INVALID=1,KIFA_LIMIT=2,KIFA_NO_PATH=3,KIFA_NOMEM=4};
/* Matrices row-major; observations -1 = missing, otherwise 0..k-1.
 * Caller owns arrays, lengths must match dimensions and buffers must not overlap.
 * Output states capacity >= n. cost is negative log joint probability.
 * For n=0, obs/out may be NULL. No output is guaranteed on error. */
int kifa_map_v1(size_t m,size_t k,const double *pi,const double *a,const double *b,
 size_t n,const int32_t *obs,int32_t *out,double *cost);
/* KPM1 predictor residual transform, direction 0 encode / 1 decode.
 * Input and output n signed trits; no overlap except identical buffers.
 * No allocation, no SHA or KTF1 frame handling. Caller verifies model identity. */
int kifa_predictive_v1(const uint8_t *model,size_t model_len,size_t n,const int8_t *in,int8_t *out,int inverse);
#ifdef __cplusplus
}
#endif
#endif
