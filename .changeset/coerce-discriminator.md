---
'@conform-to/zod': patch
---

Fixed discriminated unions with a number, boolean or bigint discriminator, e.g. `z.discriminatedUnion('score', [z.object({ score: z.literal(1) }), ...])`. The form value was compared before it was coerced, so no option ever matched.
