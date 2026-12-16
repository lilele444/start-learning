#!/usr/bin/env python3
"""
Helper CLI for Antigravity Mentor to inspect pending submissions and publish structured reviews.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from server import (
    DATA_FILES,
    LATEST_AI_MD,
    ensure_data_files,
    handle_mentor_apply,
    regenerate_ai_summary,
)


def main() -> None:
    parser = argparse.ArgumentParser(description="HW-LAB Mentor CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("pending", help="Print pending submissions markdown summary")

    apply_p = sub.add_parser("apply", help="Apply review payload JSON file")
    apply_p.add_argument("json_file", help="Path to JSON file containing reviews/weaknesses/new_questions")

    args = parser.parse_args()
    ensure_data_files()

    if args.cmd == "pending":
        regenerate_ai_summary()
        print(LATEST_AI_MD.read_text(encoding="utf-8"))
    elif args.cmd == "apply":
        p = Path(args.json_file)
        payload = json.loads(p.read_text(encoding="utf-8"))
        res = handle_mentor_apply(payload)
        print(json.dumps(res, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
