"""Compute the WCAG relative-luminance ratio for two opaque sRGB hex colors."""
import argparse
import json
import math
import re


def luminance(color):
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        raise ValueError("Expected opaque #RRGGBB sRGB color")
    srgb = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return sum(c * weight for c, weight in zip(linear, (0.2126, 0.7152, 0.0722)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("foreground")
    parser.add_argument("background")
    parser.add_argument("--threshold", type=float, default=4.5)
    args = parser.parse_args()
    try:
        if not math.isfinite(args.threshold) or not 1 <= args.threshold <= 21:
            raise ValueError("Threshold must be finite and within 1–21")
        a, b = sorted((luminance(args.foreground), luminance(args.background)))
        ratio = (b + 0.05) / (a + 0.05)
    except ValueError as exc:
        print(json.dumps({"error": str(exc)}))
        return 2
    passed = ratio >= args.threshold
    # Do not round up to pass the threshold.
    print(json.dumps({"ratio": round(ratio, 2), "threshold": args.threshold, "pass": passed}))
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
