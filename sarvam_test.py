import os
from pathlib import Path
from sarvamai import SarvamAI


def load_env_key(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if value:
        return value

    env_path = Path(__file__).resolve().parent / ".env"
    if env_path.exists():
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            if key.strip() == name:
                cleaned = val.strip().strip('"').strip("'")
                if cleaned:
                    return cleaned

    raise RuntimeError(f"{name} is not set. Paste your key into .env and try again.")


client = SarvamAI(api_subscription_key=load_env_key("SARVAM_API_KEY"))

response = client.chat.completions(
    model="sarvam-105b-conversations",
    messages=[{"role": "user", "content": "Say hello in one short sentence."}],
)

print(response.choices[0].message.content)
