import json, os, sys, torch
from diffusers import StableDiffusionXLPipeline, DPMSolverMultistepScheduler
S = json.load(open("medora/shots.json"))
sid = sys.argv[1]
p = dict(S["shots"])[sid]
torch.set_num_threads(os.cpu_count())
pipe = StableDiffusionXLPipeline.from_pretrained("SG161222/RealVisXL_V4.0_Lightning", torch_dtype=torch.float32)
pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, algorithm_type="sde-dpmsolver++", use_karras_sigmas=True)
os.makedirs("pub", exist_ok=True)
for k, seed in enumerate([11, 42]):
    g = torch.Generator().manual_seed(seed)
    im = pipe(prompt=p + ", " + S["style"], negative_prompt=S["neg"], width=768, height=1344,
              num_inference_steps=6, guidance_scale=2.0, generator=g).images[0]
    im.save(f"pub/{sid}_{k}.jpg", quality=93); print("done", sid, k, flush=True)
