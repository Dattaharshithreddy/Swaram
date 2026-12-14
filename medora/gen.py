# Kaggle cell: generate Medora stills with RealVisXL on a T4.
import json, os, torch, zipfile
os.system("pip -q install -U diffusers transformers accelerate safetensors >/dev/null 2>&1")
from diffusers import StableDiffusionXLPipeline, DPMSolverMultistepScheduler
S = MEDORA
pipe = StableDiffusionXLPipeline.from_pretrained("SG161222/RealVisXL_V4.0", torch_dtype=torch.float16, variant="fp16").to("cuda")
pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, use_karras_sigmas=True)
pipe.enable_vae_tiling()
os.makedirs("/kaggle/working/out", exist_ok=True)
for sid, p in S["shots"]:
    for k, seed in enumerate([11, 42]):
        g = torch.Generator("cuda").manual_seed(seed)
        im = pipe(prompt=p + ", " + S["style"], negative_prompt=S["neg"], width=768, height=1344,
                  num_inference_steps=30, guidance_scale=5.5, generator=g).images[0]
        im.save(f"/kaggle/working/out/{sid}_{k}.jpg", quality=93)
        print("done", sid, k, flush=True)
with zipfile.ZipFile("/kaggle/working/medora.zip", "w") as z:
    for f in sorted(os.listdir("/kaggle/working/out")):
        z.write("/kaggle/working/out/" + f, f)
print("ALL DONE")
