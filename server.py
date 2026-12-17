#!/usr/bin/env python3
"""
HW-LAB Local Training Platform Server
Zero-dependency Python 3.11 HTTP server with JSON/Markdown AI data bridge.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import mimetypes
import re
import threading
from datetime import datetime
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

import qa_engine

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
STATIC_DIR = BASE_DIR / "static"
NOTES_DIR = BASE_DIR / "notes"

DATA_LOCK = threading.RLock()

DATA_FILES = {
    "questions": DATA_DIR / "questions.json",
    "submissions": DATA_DIR / "submissions.json",
    "drafts": DATA_DIR / "drafts.json",
    "reviews": DATA_DIR / "reviews.json",
    "weaknesses": DATA_DIR / "weaknesses.json",
    "project_tracker": DATA_DIR / "project_tracker.json",
    "concepts": DATA_DIR / "concepts.json",
    "study_plan": DATA_DIR / "study_plan.json",
    "qa_history": DATA_DIR / "qa_history.json",
    "fpga_tasks": DATA_DIR / "fpga_tasks.json",
    "fpga_submissions": DATA_DIR / "fpga_submissions.json",
    "pcb_drills": DATA_DIR / "pcb_drills.json",
    "pcb_progress": DATA_DIR / "pcb_progress.json",
}
AI_CONFIG_FILE = DATA_DIR / "ai_config.json"
LATEST_AI_MD = DATA_DIR / "latest_for_ai.md"


def _next_wk_id(weaknesses: list[dict[str, Any]]) -> str:
    nums = []
    for w in weaknesses:
        wid = str(w.get("id", ""))
        if wid.startswith("WK-") and wid[3:].isdigit():
            nums.append(int(wid[3:]))
    return f"WK-{(max(nums) if nums else 0) + 1:03d}"


def now_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def read_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def compute_data_version() -> str:
    h = hashlib.sha256()
    for key in sorted(DATA_FILES.keys()):
        p = DATA_FILES[key]
        if p.exists():
            st = p.stat()
            h.update(f"{key}:{st.st_mtime_ns}:{st.st_size};".encode("utf-8"))
        else:
            h.update(f"{key}:missing;".encode("utf-8"))
    if NOTES_DIR.exists():
        for p in sorted(NOTES_DIR.glob("*.md")):
            st = p.stat()
            h.update(f"note:{p.name}:{st.st_mtime_ns}:{st.st_size};".encode("utf-8"))
    return h.hexdigest()[:16]


def ensure_data_files() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    NOTES_DIR.mkdir(parents=True, exist_ok=True)
    defaults = {
        "questions": {"meta": {"version": 1, "updated_at": now_iso()}, "questions": []},
        "submissions": {"next_batch_id": 1, "next_submission_id": 1, "submissions": []},
        "drafts": {"drafts": {}},
        "reviews": {"reviews": [], "mentor_messages": []},
        "weaknesses": {"weaknesses": []},
        "project_tracker": {"projects": []},
        "concepts": {"concepts": []},
        "study_plan": {"current_week": "week1", "current_day_id": "w1_day2", "weeks": []},
        "qa_history": {"next_msg_id": 1, "messages": []},
        "fpga_tasks": {"version": 1, "default_task_id": "FPGA-02", "tasks": []},
        "fpga_submissions": {"next_submission_id": 1, "drafts": {}, "submissions": [], "reviews": []},
        "pcb_drills": {"version": 1, "drills": [], "reference_cards": [], "checklist": []},
        "pcb_progress": {"attempts": {}, "checklist_done": {}, "submissions": [], "reviews": [], "next_sub_id": 1},
    }
    for key, default_val in defaults.items():
        if not DATA_FILES[key].exists():
            write_json(DATA_FILES[key], default_val)
    if not AI_CONFIG_FILE.exists():
        write_json(AI_CONFIG_FILE, dict(qa_engine.DEFAULT_AI_CONFIG))
    regenerate_ai_summary()


def regenerate_ai_summary() -> None:
    """Generate a clean Markdown digest of pending & recent submissions for Antigravity."""
    with DATA_LOCK:
        q_data = read_json(DATA_FILES["questions"], {"questions": []})
        s_data = read_json(DATA_FILES["submissions"], {"submissions": []})
        r_data = read_json(DATA_FILES["reviews"], {"reviews": []})
        w_data = read_json(DATA_FILES["weaknesses"], {"weaknesses": []})

        q_map = {q["id"]: q for q in q_data.get("questions", [])}
        reviewed_ids = {r.get("submission_id") for r in r_data.get("reviews", [])}
        pending = [
            s
            for s in s_data.get("submissions", [])
            if s.get("status") == "pending_review" and s.get("id") not in reviewed_ids
        ]

        lines: list[str] = [
            "# HW-LAB 待评改答题汇总（供 Antigravity 读取）",
            "",
            f"- 更新时间：{now_iso()}",
            f"- 待评改题数：{len(pending)}",
            f"- 历史已评改数：{len(r_data.get('reviews', []))}",
            f"- 活跃短板标签数：{len([w for w in w_data.get('weaknesses', []) if w.get('status') != 'mastered'])}",
            "",
        ]

        if not pending:
            lines.append("> 当前没有待评改的提交。")
        else:
            lines.append("## 待评改答题明细")
            lines.append("")
            for sub in pending:
                q = q_map.get(sub.get("question_id"), {})
                conf_map = {
                    "confident": "较有把握",
                    "unsure": "有点模糊/不确定",
                    "stuck": "完全卡壳/不会",
                }
                conf_label = conf_map.get(sub.get("confidence", "unsure"), sub.get("confidence", ""))
                lines.extend(
                    [
                        f"### [{sub.get('id')}] {sub.get('question_id')} · {q.get('title', '未知题目')}",
                        f"- 提交批次：`#{sub.get('batch_id')}` | 提交时间：{sub.get('submitted_at')} | 用时：{sub.get('elapsed_sec', 0)}s",
                        f"- 阶段/模块：{q.get('stage_label', q.get('stage', ''))} / {q.get('category', '')} | 关联项目：{', '.join(q.get('project_links', [])) or '通用基础'}",
                        f"- 掌握度自评：**{conf_label}**",
                        f"- 知识点标签：{', '.join(q.get('tags', []))}",
                        "",
                        "**题干摘要：**",
                        q.get("prompt", "").strip(),
                        "",
                        "**学生作答：**",
                    ]
                )
                answers = sub.get("answers", {})
                parts = q.get("parts", [])
                if parts:
                    for part in parts:
                        pid = part["id"]
                        ans_text = (answers.get(pid) or "").strip() or "（未填写）"
                        lines.append(f"- **{part.get('label', pid)}**（{part.get('prompt', '')}）")
                        lines.append(f"  > {ans_text.replace(chr(10), chr(10) + '  > ')}")
                else:
                    raw = (answers.get("main") or json.dumps(answers, ensure_ascii=False)).strip()
                    lines.append(f"> {raw}")

                if sub.get("stuck_note"):
                    lines.append(f"- **卡壳/疑问备注**：{sub['stuck_note']}")
                lines.append("")

        active_weak = [w for w in w_data.get("weaknesses", []) if w.get("status") != "mastered"]
        if active_weak:
            lines.append("## 当前已记录未攻克短板")
            lines.append("")
            for w in active_weak:
                lines.append(
                    f"- **{w.get('topic')}**（{w.get('category', '')} / 严重度：{w.get('severity', 'medium')} / 触发 {w.get('count', 1)} 次）：{w.get('summary', '')}"
                )
            lines.append("")

        qa_data = read_json(DATA_FILES["qa_history"], {"messages": []})
        pending_qa = [m for m in qa_data.get("messages", []) if m.get("role") == "user" and m.get("needs_mentor")]
        if pending_qa:
            lines.append("## 待导师答疑的问答框提问")
            lines.append("")
            for m in pending_qa:
                ctx_ref = m.get("context_label") or "通用提问"
                lines.append(f"- **[{m.get('id')}]**（{m.get('created_at', '')} | 关联：{ctx_ref}）：{m.get('content', '')}")
            lines.append("")

        fpga_t = read_json(DATA_FILES["fpga_tasks"], {"tasks": []})
        fpga_s = read_json(DATA_FILES["fpga_submissions"], {"submissions": [], "reviews": []})
        f_reviewed = {r.get("submission_id") for r in fpga_s.get("reviews", [])}
        f_pending = [s for s in fpga_s.get("submissions", []) if s.get("status") == "pending_review" and s.get("id") not in f_reviewed]
        if f_pending:
            ft_map = {t["id"]: t for t in fpga_t.get("tasks", [])}
            lines.append("## 待评改 FPGA 时序图作答")
            lines.append("")
            for sub in f_pending:
                tid = sub.get("task_id", "")
                ft = ft_map.get(tid, {})
                cycles = int(ft.get("cycles") or 0)
                score_info = sub.get("auto_grade") or {}
                lines.append(f"### [{sub['id']}] {tid} · {ft.get('title', tid)}")
                lines.append(f"- 提交时间：{sub.get('submitted_at', '')} | 自检匹配：{score_info.get('correct', 0)}/{score_info.get('total', 0)} 拍（{score_info.get('pct', '-')}%）")
                if cycles > 0 and ft.get("signals"):
                    hdr = "| 信号 (类型) | R | " + " | ".join(str(i + 1) for i in range(cycles)) + " |"
                    sep = "| :--- | :---: | " + " | ".join(":---:" for _ in range(cycles)) + " |"
                    lines.append("")
                    lines.append(hdr)
                    lines.append(sep)
                    drawn = sub.get("waveforms") or {}
                    for sig in ft["signals"]:
                        sn = sig["name"]
                        kind = sig.get("kind", "reg")
                        vals = sig.get("values", []) if kind == "input" else drawn.get(sn, [])
                        cells = [str(vals[i]) if i < len(vals) and str(vals[i]) != "" else "·" for i in range(cycles)]
                        lines.append(f"| `{sn}` ({kind}) | {sig.get('reset', '')} | " + " | ".join(cells) + " |")
                    lines.append("")
                t_ans = sub.get("thinking_answers") or {}
                if ft.get("thinking_questions"):
                    lines.append("**思考题作答：**")
                    for tq in ft["thinking_questions"]:
                        qid = tq["id"]
                        ans = (t_ans.get(qid) or "").strip() or "（未填写）"
                        lines.append(f"- **{qid}**（{tq.get('prompt', '')}）：{ans}")
                    lines.append("")

        pcb_d = read_json(DATA_FILES["pcb_drills"], {"drills": []})
        pcb_p = read_json(DATA_FILES["pcb_progress"], {"submissions": [], "reviews": []})
        p_reviewed = {r.get("submission_id") for r in pcb_p.get("reviews", [])}
        p_pending = [s for s in pcb_p.get("submissions", []) if s.get("status") == "pending_review" and s.get("id") not in p_reviewed]
        if p_pending:
            pd_map = {d["id"]: d for d in pcb_d.get("drills", [])}
            lines.append("## 待评改 PCB 审图笔记提交")
            lines.append("")
            for sub in p_pending:
                did = sub.get("drill_id", "")
                dd = pd_map.get(did, {})
                lines.append(f"### [{sub['id']}] {did} · {dd.get('title', did)}")
                lines.append(f"- 提交时间：{sub.get('submitted_at', '')} | 得分：{sub.get('score', '-')}%")
                if sub.get("note"):
                    lines.append(f"- **学生审图心得/疑问**：{sub['note']}")
                lines.append("")

        LATEST_AI_MD.write_text("\n".join(lines), encoding="utf-8")


def get_public_ai_config() -> dict[str, Any]:
    cfg = read_json(AI_CONFIG_FILE, dict(qa_engine.DEFAULT_AI_CONFIG))
    raw_key = (cfg.get("api_key") or "").strip()
    masked = ""
    if raw_key:
        masked = f"****{raw_key[-4:]}" if len(raw_key) > 4 else "****"
    return {
        "provider": cfg.get("provider", "local"),
        "base_url": cfg.get("base_url", ""),
        "model": cfg.get("model", ""),
        "spoiler_free": bool(cfg.get("spoiler_free", True)),
        "proxy_mode": cfg.get("proxy_mode", "system"),
        "proxy_url": cfg.get("proxy_url", ""),
        "has_api_key": bool(raw_key),
        "api_key_masked": masked,
        "llm_ready": qa_engine.is_llm_configured(cfg),
        "presets": qa_engine.LLM_PRESETS,
    }


def build_full_state() -> dict[str, Any]:
    with DATA_LOCK:
        q_data = read_json(DATA_FILES["questions"], {"questions": []})
        s_data = read_json(DATA_FILES["submissions"], {"submissions": []})
        d_data = read_json(DATA_FILES["drafts"], {"drafts": {}})
        r_data = read_json(DATA_FILES["reviews"], {"reviews": [], "mentor_messages": []})
        w_data = read_json(DATA_FILES["weaknesses"], {"weaknesses": []})
        p_data = read_json(DATA_FILES["project_tracker"], {"projects": []})
        c_data = read_json(DATA_FILES["concepts"], {"concepts": []})
        plan_data = read_json(DATA_FILES["study_plan"], {"weeks": []})
        qa_data = read_json(DATA_FILES["qa_history"], {"messages": []})
        fpga_t_data = read_json(DATA_FILES["fpga_tasks"], {"default_task_id": "FPGA-02", "tasks": []})
        fpga_s_data = read_json(DATA_FILES["fpga_submissions"], {"drafts": {}, "submissions": [], "reviews": []})
        pcb_d_data = read_json(DATA_FILES["pcb_drills"], {"drills": [], "reference_cards": [], "checklist": []})
        pcb_p_data = read_json(DATA_FILES["pcb_progress"], {"attempts": {}, "checklist_done": {}, "submissions": [], "reviews": []})

        notes_list: list[dict[str, Any]] = []
        if NOTES_DIR.exists():
            note_files = [p for p in NOTES_DIR.glob("*.md") if p.is_file()]
            note_files.sort(key=lambda p: (p.stat().st_mtime, p.name), reverse=True)
            for p in note_files:
                text = ""
                try:
                    text = p.read_text(encoding="utf-8")
                except Exception:
                    pass
                st = p.stat()
                notes_list.append(
                    {
                        "name": p.name,
                        "title": _extract_note_title(text, p.stem),
                        "updated_at": datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M"),
                        "char_count": len(text),
                        "size": st.st_size,
                    }
                )

        return {
            "version": compute_data_version(),
            "server_time": now_iso(),
            "data_paths": {
                "base_dir": str(BASE_DIR),
                "latest_for_ai": str(LATEST_AI_MD),
                "submissions": str(DATA_FILES["submissions"]),
                "reviews": str(DATA_FILES["reviews"]),
                "weaknesses": str(DATA_FILES["weaknesses"]),
                "questions": str(DATA_FILES["questions"]),
                "project_tracker": str(DATA_FILES["project_tracker"]),
            },
            "questions": q_data.get("questions", []),
            "submissions": s_data.get("submissions", []),
            "drafts": d_data.get("drafts", {}),
            "reviews": r_data.get("reviews", []),
            "mentor_messages": r_data.get("mentor_messages", []),
            "weaknesses": w_data.get("weaknesses", []),
            "projects": p_data.get("projects", []),
            "concepts": c_data.get("concepts", []),
            "study_plan": plan_data,
            "notes": notes_list,
            "qa_messages": qa_data.get("messages", []),
            "qa_config": get_public_ai_config(),
            "fpga_default_task_id": fpga_t_data.get("default_task_id", "FPGA-02"),
            "fpga_tasks": fpga_t_data.get("tasks", []),
            "fpga_drafts": fpga_s_data.get("drafts", {}),
            "fpga_submissions": fpga_s_data.get("submissions", []),
            "fpga_reviews": fpga_s_data.get("reviews", []),
            "pcb_source_doc": pcb_d_data.get("source_doc", ""),
            "pcb_drills": pcb_d_data.get("drills", []),
            "pcb_cards": pcb_d_data.get("reference_cards", []),
            "pcb_checklist": pcb_d_data.get("checklist", []),
            "pcb_progress": pcb_p_data,
        }


def handle_submit(payload: dict[str, Any]) -> dict[str, Any]:
    items = payload.get("items")
    if not items and payload.get("question_id"):
        items = [payload]
    if not items or not isinstance(items, list):
        raise ValueError("提交内容不能为空")

    with DATA_LOCK:
        q_data = read_json(DATA_FILES["questions"], {"questions": []})
        q_map = {q["id"]: q for q in q_data.get("questions", [])}
        s_data = read_json(
            DATA_FILES["submissions"],
            {"next_batch_id": 1, "next_submission_id": 1, "submissions": []},
        )
        d_data = read_json(DATA_FILES["drafts"], {"drafts": {}})
        w_data = read_json(DATA_FILES["weaknesses"], {"weaknesses": []})

        batch_id = int(s_data.get("next_batch_id", 1))
        next_sub_id = int(s_data.get("next_submission_id", 1))
        created: list[dict[str, Any]] = []

        for item in items:
            qid = item.get("question_id")
            if qid not in q_map:
                raise ValueError(f"未知题目 ID: {qid}")
            answers = item.get("answers", {})
            if not isinstance(answers, dict):
                answers = {"main": str(answers)}

            sub_id = f"SUB-{next_sub_id:04d}"
            next_sub_id += 1
            confidence = item.get("confidence", "unsure")
            stuck_note = (item.get("stuck_note") or "").strip()

            record = {
                "id": sub_id,
                "batch_id": batch_id,
                "question_id": qid,
                "question_title": q_map[qid].get("title", ""),
                "stage": q_map[qid].get("stage", ""),
                "category": q_map[qid].get("category", ""),
                "answers": answers,
                "confidence": confidence,
                "stuck_note": stuck_note,
                "elapsed_sec": int(item.get("elapsed_sec") or 0),
                "submitted_at": now_iso(),
                "status": "pending_review",
            }
            s_data["submissions"].append(record)
            created.append(record)

            # Remove saved draft once submitted
            d_data.get("drafts", {}).pop(qid, None)

            # Log self-reported stuck signal into weaknesses for early visibility
            if confidence == "stuck":
                q = q_map[qid]
                topic = q.get("tags", [q.get("title", qid)])[0]
                existing = next(
                    (w for w in w_data["weaknesses"] if w.get("topic") == topic),
                    None,
                )
                if existing:
                    existing["count"] = int(existing.get("count", 1)) + 1
                    existing["status"] = "open"
                    existing["updated_at"] = now_iso()
                    if qid not in existing.get("related_questions", []):
                        existing.setdefault("related_questions", []).append(qid)
                    if stuck_note:
                        existing["summary"] = stuck_note
                else:
                    w_data["weaknesses"].append(
                        {
                            "id": _next_wk_id(w_data["weaknesses"]),
                            "topic": topic,
                            "category": q.get("category", "通用基础"),
                            "severity": "high",
                            "status": "open",
                            "source": "self_reported",
                            "count": 1,
                            "summary": stuck_note or f"在题目 {qid}（{q.get('title', '')}）标记为完全卡壳，待导师拆解。",
                            "targeted_guide": "",
                            "related_questions": [qid],
                            "updated_at": now_iso(),
                        }
                    )

        s_data["next_batch_id"] = batch_id + 1
        s_data["next_submission_id"] = next_sub_id

        write_json(DATA_FILES["submissions"], s_data)
        write_json(DATA_FILES["drafts"], d_data)
        write_json(DATA_FILES["weaknesses"], w_data)
        regenerate_ai_summary()

        qids_text = "、".join(c["question_id"] for c in created)
        prompt_text = (
            f"我刚在本地 HW-LAB 平台提交了批次 #{batch_id} 的答题（{qids_text}），"
            f"请直接读取本地答题数据并逐题评改，针对我暴露出的问题做讲解和定向加练。"
        )
        return {
            "ok": True,
            "batch_id": batch_id,
            "created": created,
            "ai_prompt": prompt_text,
            "version": compute_data_version(),
        }


def handle_save_draft(payload: dict[str, Any]) -> dict[str, Any]:
    qid = payload.get("question_id")
    if not qid:
        raise ValueError("缺少 question_id")
    with DATA_LOCK:
        d_data = read_json(DATA_FILES["drafts"], {"drafts": {}})
        d_data.setdefault("drafts", {})[qid] = {
            "answers": payload.get("answers", {}),
            "confidence": payload.get("confidence", "unsure"),
            "stuck_note": payload.get("stuck_note", ""),
            "elapsed_sec": int(payload.get("elapsed_sec") or 0),
            "updated_at": now_iso(),
        }
        write_json(DATA_FILES["drafts"], d_data)
        return {"ok": True, "version": compute_data_version()}


def handle_project_update(payload: dict[str, Any]) -> dict[str, Any]:
    project_id = payload.get("project_id")
    item_id = payload.get("item_id")
    if not project_id or not item_id:
        raise ValueError("缺少 project_id 或 item_id")

    with DATA_LOCK:
        p_data = read_json(DATA_FILES["project_tracker"], {"projects": []})
        updated = False
        for proj in p_data.get("projects", []):
            if proj.get("id") == project_id:
                for item in proj.get("checklist", []):
                    if item.get("id") == item_id:
                        if "done" in payload:
                            item["done"] = bool(payload["done"])
                        if "measured_value" in payload:
                            item["measured_value"] = str(payload["measured_value"])
                        if "notes" in payload:
                            item["notes"] = str(payload["notes"])
                        item["updated_at"] = now_iso()
                        updated = True
                        break
        if not updated:
            raise ValueError("未找到对应的项目检查项")
        write_json(DATA_FILES["project_tracker"], p_data)
        return {"ok": True, "version": compute_data_version()}


def handle_weakness_status(payload: dict[str, Any]) -> dict[str, Any]:
    wid = payload.get("weakness_id")
    status = payload.get("status")
    if not wid or status not in ("open", "improving", "mastered"):
        raise ValueError("参数无效")
    with DATA_LOCK:
        w_data = read_json(DATA_FILES["weaknesses"], {"weaknesses": []})
        found = False
        for w in w_data.get("weaknesses", []):
            if w.get("id") == wid:
                w["status"] = status
                w["updated_at"] = now_iso()
                found = True
                break
        if not found:
            raise ValueError(f"未找到短板记录 {wid}")
        write_json(DATA_FILES["weaknesses"], w_data)
        regenerate_ai_summary()
        return {"ok": True, "version": compute_data_version()}


def handle_plan_update(payload: dict[str, Any]) -> dict[str, Any]:
    with DATA_LOCK:
        plan = read_json(DATA_FILES["study_plan"], {"weeks": []})
        if "current_day_id" in payload:
            plan["current_day_id"] = str(payload["current_day_id"])
            for wk in plan.get("weeks", []):
                for d in wk.get("days", []):
                    if d.get("status") == "done":
                        continue
                    if d.get("id") == plan["current_day_id"]:
                        d["status"] = "active"
                    elif d.get("status") == "active":
                        d["status"] = "pending"
        if "milestone_concept_id" in payload and "status" in payload:
            cid = payload["milestone_concept_id"]
            st = payload["status"]
            if st not in ("open", "improving", "mastered"):
                raise ValueError("无效状态")
            for wk in plan.get("weeks", []):
                for m in wk.get("milestones", []):
                    if m.get("concept_id") == cid:
                        m["status"] = st
        if "unlock_week_id" in payload:
            wid = payload["unlock_week_id"]
            for wk in plan.get("weeks", []):
                if wk.get("id") == wid:
                    wk["unlocked"] = True
        write_json(DATA_FILES["study_plan"], plan)
        return {"ok": True, "version": compute_data_version()}


def handle_mentor_apply(payload: dict[str, Any]) -> dict[str, Any]:
    """Endpoint/helper for Antigravity mentor to atomically publish reviews, weakness updates, and new drill questions."""
    with DATA_LOCK:
        s_data = read_json(DATA_FILES["submissions"], {"submissions": []})
        r_data = read_json(DATA_FILES["reviews"], {"reviews": [], "mentor_messages": []})
        w_data = read_json(DATA_FILES["weaknesses"], {"weaknesses": []})
        q_data = read_json(DATA_FILES["questions"], {"meta": {}, "questions": []})

        sub_map = {s["id"]: s for s in s_data.get("submissions", [])}

        # 1. Apply reviews
        for rev in payload.get("reviews", []):
            sid = rev.get("submission_id")
            if not sid:
                continue
            rev.setdefault("reviewed_at", now_iso())
            existing_idx = next(
                (i for i, r in enumerate(r_data["reviews"]) if r.get("submission_id") == sid),
                None,
            )
            if existing_idx is not None:
                r_data["reviews"][existing_idx] = rev
            else:
                r_data["reviews"].append(rev)
            if sid in sub_map:
                sub_map[sid]["status"] = "reviewed"

        # 2. Optional mentor summary message
        if payload.get("mentor_message"):
            msg = payload["mentor_message"]
            if isinstance(msg, str):
                msg = {"title": "导师评改总结", "body": msg}
            msg.setdefault("id", f"MSG-{len(r_data.get('mentor_messages', [])) + 1:03d}")
            msg.setdefault("created_at", now_iso())
            r_data.setdefault("mentor_messages", []).insert(0, msg)

        # 3. Upsert weaknesses
        for wk in payload.get("weaknesses", []):
            topic = wk.get("topic")
            if not topic:
                continue
            existing = next(
                (w for w in w_data["weaknesses"] if w.get("topic") == topic),
                None,
            )
            if existing:
                for field in ("category", "severity", "status", "summary", "targeted_guide"):
                    if field in wk and wk[field] is not None:
                        existing[field] = wk[field]
                existing["source"] = "mentor_diagnosed"
                existing["count"] = int(existing.get("count", 1)) + int(wk.get("delta_count", 0))
                for qid in wk.get("related_questions", []):
                    if qid not in existing.get("related_questions", []):
                        existing.setdefault("related_questions", []).append(qid)
                existing["updated_at"] = now_iso()
            else:
                w_data["weaknesses"].append(
                    {
                        "id": _next_wk_id(w_data["weaknesses"]),
                        "topic": topic,
                        "category": wk.get("category", "通用基础"),
                        "severity": wk.get("severity", "high"),
                        "status": wk.get("status", "open"),
                        "source": "mentor_diagnosed",
                        "count": int(wk.get("count", 1)),
                        "summary": wk.get("summary", ""),
                        "targeted_guide": wk.get("targeted_guide", ""),
                        "related_questions": wk.get("related_questions", []),
                        "updated_at": now_iso(),
                    }
                )

        # 4. Append new targeted remediation/follow-up questions
        existing_qids = {q["id"] for q in q_data.get("questions", [])}
        added_qids: list[str] = []
        for nq in payload.get("new_questions", []):
            qid = nq.get("id")
            if not qid:
                continue
            nq.setdefault("created_at", now_iso())
            if qid in existing_qids:
                idx = next(i for i, q in enumerate(q_data["questions"]) if q["id"] == qid)
                q_data["questions"][idx] = nq
            else:
                q_data["questions"].append(nq)
                existing_qids.add(qid)
                added_qids.append(qid)

        q_data.setdefault("meta", {})["updated_at"] = now_iso()

        # 5. Optional direct replies to escalated Q&A questions
        qa_replies = payload.get("qa_replies", [])
        if qa_replies:
            qa_data = read_json(DATA_FILES["qa_history"], {"next_msg_id": 1, "messages": []})
            next_mid = int(qa_data.get("next_msg_id", len(qa_data.get("messages", [])) + 1))
            for qr in qa_replies:
                q_mid = qr.get("question_msg_id")
                reply_txt = (qr.get("reply") or "").strip()
                if not reply_txt:
                    continue
                for m in qa_data["messages"]:
                    if m.get("id") == q_mid:
                        m["needs_mentor"] = False
                        m["mentor_answered"] = True
                qa_data["messages"].append(
                    {
                        "id": f"QA-{next_mid:04d}",
                        "role": "assistant",
                        "source": "antigravity_mentor",
                        "reply_to": q_mid or "",
                        "content": reply_txt,
                        "created_at": now_iso(),
                    }
                )
                next_mid += 1
            qa_data["next_msg_id"] = next_mid
            write_json(DATA_FILES["qa_history"], qa_data)

        # 6. Optional FPGA timing reviews and new mentor-verified FPGA tasks
        fpga_reviews = payload.get("fpga_reviews", [])
        new_fpga_tasks = payload.get("new_fpga_tasks", [])
        if fpga_reviews or new_fpga_tasks:
            ft_data = read_json(DATA_FILES["fpga_tasks"], {"version": 1, "default_task_id": "FPGA-02", "tasks": []})
            fs_data = read_json(DATA_FILES["fpga_submissions"], {"next_submission_id": 1, "drafts": {}, "submissions": [], "reviews": []})
            fsub_map = {s["id"]: s for s in fs_data.get("submissions", [])}
            for frev in fpga_reviews:
                fsid = frev.get("submission_id")
                if not fsid:
                    continue
                frev.setdefault("reviewed_at", now_iso())
                idx = next((i for i, r in enumerate(fs_data.get("reviews", [])) if r.get("submission_id") == fsid), None)
                if idx is not None:
                    fs_data["reviews"][idx] = frev
                else:
                    fs_data.setdefault("reviews", []).append(frev)
                if fsid in fsub_map:
                    fsub_map[fsid]["status"] = "reviewed"
            for nft in new_fpga_tasks:
                tid = nft.get("id")
                if not tid:
                    continue
                idx = next((i for i, t in enumerate(ft_data.get("tasks", [])) if t.get("id") == tid), None)
                if idx is not None:
                    ft_data["tasks"][idx] = nft
                else:
                    ft_data.setdefault("tasks", []).append(nft)
            write_json(DATA_FILES["fpga_tasks"], ft_data)
            write_json(DATA_FILES["fpga_submissions"], fs_data)

        # 7. Optional PCB mentor reviews
        pcb_reviews = payload.get("pcb_reviews", [])
        if pcb_reviews:
            pp_data = read_json(DATA_FILES["pcb_progress"], {"attempts": {}, "checklist_done": {}, "submissions": [], "reviews": [], "next_sub_id": 1})
            psub_map = {s["id"]: s for s in pp_data.get("submissions", [])}
            for prev in pcb_reviews:
                psid = prev.get("submission_id")
                if not psid:
                    continue
                prev.setdefault("reviewed_at", now_iso())
                idx = next((i for i, r in enumerate(pp_data.get("reviews", [])) if r.get("submission_id") == psid), None)
                if idx is not None:
                    pp_data["reviews"][idx] = prev
                else:
                    pp_data.setdefault("reviews", []).append(prev)
                if psid in psub_map:
                    psub_map[psid]["status"] = "reviewed"
            write_json(DATA_FILES["pcb_progress"], pp_data)

        write_json(DATA_FILES["submissions"], s_data)
        write_json(DATA_FILES["reviews"], r_data)
        write_json(DATA_FILES["weaknesses"], w_data)
        write_json(DATA_FILES["questions"], q_data)
        regenerate_ai_summary()

        return {
            "ok": True,
            "reviewed_count": len(payload.get("reviews", [])),
            "added_questions": added_qids,
            "qa_replied_count": len(qa_replies),
            "version": compute_data_version(),
        }


def handle_qa_config_save(payload: dict[str, Any]) -> dict[str, Any]:
    with DATA_LOCK:
        cfg = read_json(AI_CONFIG_FILE, dict(qa_engine.DEFAULT_AI_CONFIG))
        if "provider" in payload:
            cfg["provider"] = str(payload["provider"]).strip() or "local"
        if "base_url" in payload:
            cfg["base_url"] = str(payload["base_url"]).strip()
        if "model" in payload:
            cfg["model"] = str(payload["model"]).strip()
        if "spoiler_free" in payload:
            cfg["spoiler_free"] = bool(payload["spoiler_free"])
        if "proxy_mode" in payload and payload["proxy_mode"] in ("system", "direct", "custom"):
            cfg["proxy_mode"] = str(payload["proxy_mode"])
        if "proxy_url" in payload:
            cfg["proxy_url"] = str(payload["proxy_url"]).strip()
        if payload.get("clear_api_key"):
            cfg["api_key"] = ""
        elif payload.get("api_key"):
            cfg["api_key"] = str(payload["api_key"]).strip()
        write_json(AI_CONFIG_FILE, cfg)
        return {"ok": True, "config": get_public_ai_config(), "version": compute_data_version()}


def handle_qa_escalate(payload: dict[str, Any]) -> dict[str, Any]:
    msg_id = payload.get("message_id")
    if not msg_id:
        raise ValueError("缺少 message_id")
    with DATA_LOCK:
        qa_data = read_json(DATA_FILES["qa_history"], {"next_msg_id": 1, "messages": []})
        target = None
        # Allow escalating either the user message itself or the assistant message right after it
        msgs = qa_data.get("messages", [])
        for idx, m in enumerate(msgs):
            if m.get("id") == msg_id:
                if m.get("role") == "user":
                    target = m
                elif idx > 0 and msgs[idx - 1].get("role") == "user":
                    target = msgs[idx - 1]
                break
        if not target:
            raise ValueError("未找到对应的提问记录")
        target["needs_mentor"] = True
        write_json(DATA_FILES["qa_history"], qa_data)
        regenerate_ai_summary()
        snippet = (target.get("content") or "")[:40]
        prompt = f"我在本地 HW-LAB 问答框里转交了一个疑问（{target['id']}：「{snippet}」），请读取本地数据并用大白话回答我，直接同步回问答框！"
        return {"ok": True, "question_msg_id": target["id"], "ai_prompt": prompt, "version": compute_data_version()}


def handle_qa_clear() -> dict[str, Any]:
    with DATA_LOCK:
        write_json(DATA_FILES["qa_history"], {"next_msg_id": 1, "messages": []})
        regenerate_ai_summary()
        return {"ok": True, "version": compute_data_version()}


_WINDOWS_RESERVED_NAMES = {
    "CON", "PRN", "AUX", "NUL",
    *(f"COM{i}" for i in range(1, 10)),
    *(f"LPT{i}" for i in range(1, 10)),
}
_ILLEGAL_NOTE_CHARS_RE = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


def _extract_note_title(markdown: str, fallback: str) -> str:
    for ln in str(markdown or "").splitlines():
        s = ln.strip()
        if s:
            return s.lstrip("#").strip() or fallback
    return fallback


def _write_text_atomic(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(path)


def _resolve_note_path(raw_name: str, auto_ext: bool = True) -> tuple[str, Path]:
    name = str(raw_name or "").strip()
    if not name or name in (".", "..") or ".." in name:
        raise ValueError("笔记文件名不合法")
    if _ILLEGAL_NOTE_CHARS_RE.search(name):
        raise ValueError("文件名不能包含 / \\ : * ? \" < > | 等特殊字符")
    if auto_ext and not name.lower().endswith(".md"):
        name = name + ".md"
    elif not name.lower().endswith(".md"):
        raise ValueError("笔记文件名必须以 .md 结尾")
    if name.lower().endswith(".md") and not name.endswith(".md"):
        name = name[:-3] + ".md"
    stem = name[:-3].strip()
    if not stem or stem.endswith(".") or stem.upper() in _WINDOWS_RESERVED_NAMES:
        raise ValueError("笔记文件名不合法或为系统保留名")
    if len(name) > 120:
        raise ValueError("笔记文件名过长（请控制在 120 字符以内）")
    base = NOTES_DIR.resolve()
    target = (NOTES_DIR / name).resolve()
    if target.parent != base:
        raise ValueError("不允许访问笔记目录以外的路径")
    return name, target


def _daily_note_name() -> str:
    return f"{datetime.now().strftime('%Y-%m-%d')}_今日学习笔记.md"


def _build_note_template(template: str, title: str) -> str:
    today = datetime.now().strftime("%Y-%m-%d")
    clean_title = (title or "").strip()
    if template == "daily":
        heading = clean_title or f"{today} 学习与知识点笔记"
        return (
            f"# {heading}\n\n"
            f"> 日期：{today} · 目标：把今天刷的题、刚懂的原理和踩过的坑随时记在这里。\n\n"
            "## 1. 今天做了什么（刷题 / 实验 / 画板）\n"
            "- [ ] 复习上一轮易错点\n"
            "- [ ] 完成今日主攻练习\n\n"
            "## 2. 今天真正搞懂的具体知识点\n"
            "- **知识点 1**：\n"
            "- **大白话理解**：\n\n"
            "## 3. 踩过的坑与纠偏\n"
            "- ❌ 原来以为：\n"
            "- ✅ 实际原理：\n\n"
            "## 4. 81 路功率板 / Zynq-7020 实战联动\n"
            "- \n\n"
            "## 5. 明日待办\n"
            "- [ ] \n"
        )
    if template == "concept":
        heading = clean_title or "新知识点深挖笔记"
        return (
            f"# {heading}\n\n"
            "## 一句话白话结论\n"
            "> \n\n"
            "## 生活类比\n"
            "- \n\n"
            "## 核心公式与工程红线\n"
            "| 参数 / 条件 | 工程红线 / 经验值 | 踩坑后果 |\n"
            "| :--- | :--- | :--- |\n"
            "| 示例参数 | 示例范围 | 示例后果 |\n\n"
            "## 面试常见追问\n"
            "- **问**：\n"
            "- **答**：\n"
        )
    if template == "debug":
        heading = clean_title or f"{today} 板卡调试与排错记录"
        return (
            f"# {heading}\n\n"
            "## 1. 关联项目与工况\n"
            "- 项目：81 路电源功率板 / Zynq-7020 核心板\n"
            "- 测试条件：\n\n"
            "## 2. 异常现象与实测数据\n"
            "- 波形 / 万用表读数：\n\n"
            "## 3. 根因定位\n"
            "- \n\n"
            "## 4. 解决措施与复测结果\n"
            "- [ ] 改板/飞线验证通过\n"
        )
    heading = clean_title or "新建学习笔记"
    return f"# {heading}\n\n"


def handle_note_save(payload: dict[str, Any]) -> dict[str, Any]:
    raw_name = payload.get("name", "")
    markdown = payload.get("markdown")
    if markdown is None or not isinstance(markdown, str):
        raise ValueError("缺少笔记内容 markdown")
    name, note_path = _resolve_note_path(raw_name, auto_ext=False)
    with DATA_LOCK:
        NOTES_DIR.mkdir(parents=True, exist_ok=True)
        _write_text_atomic(note_path, markdown)
        st = note_path.stat()
        return {
            "ok": True,
            "name": name,
            "title": _extract_note_title(markdown, note_path.stem),
            "updated_at": datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M"),
            "char_count": len(markdown),
            "version": compute_data_version(),
        }


def handle_note_create(payload: dict[str, Any]) -> dict[str, Any]:
    template = str(payload.get("template") or "daily").strip().lower()
    if template not in ("daily", "concept", "debug", "blank"):
        template = "blank"
    title = str(payload.get("title") or "").strip()
    raw_name = str(payload.get("name") or "").strip()
    open_if_exists = bool(payload.get("open_if_exists", False))

    if not raw_name:
        if template == "daily":
            raw_name = _daily_note_name()
        elif title:
            safe_stem = _ILLEGAL_NOTE_CHARS_RE.sub("_", title).strip(". ")[:60]
            raw_name = f"{safe_stem or datetime.now().strftime('%Y-%m-%d_%H%M%S')}.md"
        else:
            raw_name = f"{datetime.now().strftime('%Y-%m-%d_%H%M%S')}_学习笔记.md"

    name, note_path = _resolve_note_path(raw_name, auto_ext=True)
    with DATA_LOCK:
        NOTES_DIR.mkdir(parents=True, exist_ok=True)
        if note_path.exists():
            if open_if_exists:
                existing_md = note_path.read_text(encoding="utf-8")
                st = note_path.stat()
                return {
                    "ok": True,
                    "existed": True,
                    "name": name,
                    "title": _extract_note_title(existing_md, note_path.stem),
                    "markdown": existing_md,
                    "updated_at": datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M"),
                    "char_count": len(existing_md),
                    "version": compute_data_version(),
                }
            raise ValueError(f"已存在同名笔记「{name}」，请换一个名字")

        markdown = payload.get("markdown")
        if not isinstance(markdown, str):
            markdown = _build_note_template(template, title or note_path.stem)
        _write_text_atomic(note_path, markdown)
        st = note_path.stat()
        return {
            "ok": True,
            "existed": False,
            "name": name,
            "title": _extract_note_title(markdown, note_path.stem),
            "markdown": markdown,
            "updated_at": datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M"),
            "char_count": len(markdown),
            "version": compute_data_version(),
        }


def handle_note_append(payload: dict[str, Any]) -> dict[str, Any]:
    content = str(payload.get("content") or "").strip()
    if not content:
        raise ValueError("追加内容不能为空")
    raw_name = str(payload.get("name") or "").strip()
    heading = str(payload.get("heading") or "").strip()
    source_tag = str(payload.get("source_tag") or "").strip()
    create_daily = bool(payload.get("create_daily_if_missing", True))

    use_daily = not raw_name or raw_name == "__daily__"
    target_raw = _daily_note_name() if use_daily else raw_name
    name, note_path = _resolve_note_path(target_raw, auto_ext=True)

    with DATA_LOCK:
        NOTES_DIR.mkdir(parents=True, exist_ok=True)
        if note_path.exists():
            base_md = note_path.read_text(encoding="utf-8")
        elif use_daily or create_daily:
            base_md = _build_note_template("daily", "")
        else:
            raise ValueError(f"目标笔记「{name}」不存在")

        stamp = datetime.now().strftime("%H:%M")
        parts = [f"🕒 {stamp}"]
        if source_tag:
            parts.append(source_tag)
        if heading:
            parts.append(heading)
        entry_head = " · ".join(parts)

        sep = "\n\n" if base_md and not base_md.endswith("\n\n") else ("\n" if base_md and not base_md.endswith("\n") else "")
        updated_md = f"{base_md}{sep}### {entry_head}\n\n{content}\n"
        _write_text_atomic(note_path, updated_md)
        st = note_path.stat()
        return {
            "ok": True,
            "name": name,
            "title": _extract_note_title(updated_md, note_path.stem),
            "markdown": updated_md,
            "updated_at": datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M"),
            "char_count": len(updated_md),
            "version": compute_data_version(),
        }


def handle_note_rename(payload: dict[str, Any]) -> dict[str, Any]:
    old_name, old_path = _resolve_note_path(payload.get("old_name", ""), auto_ext=False)
    new_name, new_path = _resolve_note_path(payload.get("new_name", ""), auto_ext=True)
    with DATA_LOCK:
        if not old_path.is_file():
            raise ValueError("原笔记不存在")
        if old_path == new_path:
            text = old_path.read_text(encoding="utf-8")
            st = old_path.stat()
            return {
                "ok": True,
                "old_name": old_name,
                "new_name": new_name,
                "title": _extract_note_title(text, old_path.stem),
                "updated_at": datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M"),
                "version": compute_data_version(),
            }
        if new_path.exists():
            raise ValueError(f"已存在同名笔记「{new_name}」")
        old_path.rename(new_path)
        text = new_path.read_text(encoding="utf-8")
        st = new_path.stat()
        return {
            "ok": True,
            "old_name": old_name,
            "new_name": new_name,
            "title": _extract_note_title(text, new_path.stem),
            "updated_at": datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M"),
            "version": compute_data_version(),
        }


def handle_note_delete(payload: dict[str, Any]) -> dict[str, Any]:
    name, note_path = _resolve_note_path(payload.get("name", ""), auto_ext=False)
    with DATA_LOCK:
        if not note_path.is_file():
            raise ValueError("未找到要删除的笔记")
        trash_dir = NOTES_DIR / ".trash"
        trash_dir.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        trash_name = f"{stamp}_{name}"
        note_path.rename(trash_dir / trash_name)
        return {
            "ok": True,
            "deleted": name,
            "trash_name": trash_name,
            "version": compute_data_version(),
        }


def _next_fpga_task_id(tasks: list[dict[str, Any]]) -> str:
    max_num = 0
    for t in tasks:
        m = re.match(r"^FPGA-(\d+)$", str(t.get("id") or ""))
        if m:
            max_num = max(max_num, int(m.group(1)))
    return f"FPGA-{max_num + 1:02d}"


def handle_fpga_draft(payload: dict[str, Any]) -> dict[str, Any]:
    task_id = str(payload.get("task_id") or "").strip()
    if not task_id:
        raise ValueError("缺少 task_id")
    with DATA_LOCK:
        fs = read_json(DATA_FILES["fpga_submissions"], {"next_submission_id": 1, "drafts": {}, "submissions": [], "reviews": []})
        fs.setdefault("drafts", {})[task_id] = {
            "task_id": task_id,
            "waveforms": payload.get("waveforms") or {},
            "thinking_answers": payload.get("thinking_answers") or {},
            "updated_at": now_iso(),
        }
        write_json(DATA_FILES["fpga_submissions"], fs)
        return {"ok": True, "version": compute_data_version()}


def handle_fpga_submit(payload: dict[str, Any]) -> dict[str, Any]:
    task_id = str(payload.get("task_id") or "").strip()
    if not task_id:
        raise ValueError("缺少 task_id")
    with DATA_LOCK:
        ft_data = read_json(DATA_FILES["fpga_tasks"], {"tasks": []})
        task = next((t for t in ft_data.get("tasks", []) if t.get("id") == task_id), None)
        if not task:
            raise ValueError(f"未找到 FPGA 时序任务 {task_id}")
        fs = read_json(DATA_FILES["fpga_submissions"], {"next_submission_id": 1, "drafts": {}, "submissions": [], "reviews": []})
        next_id = int(fs.get("next_submission_id", len(fs.get("submissions", [])) + 1))
        sub_id = f"FSUB-{next_id:04d}"
        entry = {
            "id": sub_id,
            "task_id": task_id,
            "waveforms": payload.get("waveforms") or {},
            "thinking_answers": payload.get("thinking_answers") or {},
            "auto_grade": payload.get("auto_grade") or {},
            "submitted_at": now_iso(),
            "status": "pending_review",
        }
        fs.setdefault("submissions", []).append(entry)
        fs["next_submission_id"] = next_id + 1
        fs.setdefault("drafts", {})[task_id] = {
            "task_id": task_id,
            "waveforms": entry["waveforms"],
            "thinking_answers": entry["thinking_answers"],
            "updated_at": entry["submitted_at"],
        }
        write_json(DATA_FILES["fpga_submissions"], fs)
        regenerate_ai_summary()
        prompt_text = f"我刚在 HW-LAB 的「⏱️ FPGA 时序」提交了 {task_id}（{task.get('title', '')}）的手绘时序图与思考题（{sub_id}），请读取本地数据逐拍帮我批改！"
        return {
            "ok": True,
            "submission_id": sub_id,
            "ai_prompt": prompt_text,
            "version": compute_data_version(),
        }


def handle_fpga_task_create(payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title") or "").strip()
    verilog = str(payload.get("verilog") or "").strip()
    cycles = max(4, min(24, int(payload.get("cycles") or 12)))
    signals = payload.get("signals") or []
    if not title or not verilog or not isinstance(signals, list) or not signals:
        raise ValueError("请填写题目标题、Verilog 代码及至少 1 个信号行")
    with DATA_LOCK:
        ft_data = read_json(DATA_FILES["fpga_tasks"], {"version": 1, "default_task_id": "FPGA-02", "tasks": []})
        tasks = ft_data.setdefault("tasks", [])
        tid = str(payload.get("id") or "").strip() or _next_fpga_task_id(tasks)
        norm_sigs = []
        for s in signals:
            sname = str(s.get("name") or "").strip()
            if not sname:
                continue
            kind = str(s.get("kind") or "reg").lower()
            if kind not in ("input", "reg", "wire"):
                kind = "reg"
            width = max(1, int(s.get("width") or 1))
            reset_v = str(s.get("reset", "0"))
            sig_obj: dict[str, Any] = {
                "name": sname,
                "kind": kind,
                "width": width,
                "reset": reset_v,
                "desc": str(s.get("desc") or ""),
            }
            if s.get("format"):
                sig_obj["format"] = str(s["format"])
            if isinstance(s.get("options"), list) and s["options"]:
                sig_obj["options"] = [str(x) for x in s["options"]]
            if kind == "input":
                vals = [str(x) for x in (s.get("values") or [])]
                if len(vals) < cycles:
                    vals.extend([vals[-1] if vals else reset_v] * (cycles - len(vals)))
                sig_obj["values"] = vals[:cycles]
            elif s.get("expected"):
                exp = [str(x) for x in s["expected"]]
                if len(exp) < cycles:
                    exp.extend([exp[-1] if exp else reset_v] * (cycles - len(exp)))
                sig_obj["expected"] = exp[:cycles]
            norm_sigs.append(sig_obj)
        if not norm_sigs:
            raise ValueError("请提供至少 1 个有效信号名")
        new_task = {
            "id": tid,
            "order": len(tasks) + 1,
            "title": title,
            "module_name": str(payload.get("module_name") or "custom_rtl").strip(),
            "difficulty": str(payload.get("difficulty") or "自定义练习").strip(),
            "params_label": str(payload.get("params_label") or f"{cycles} 拍").strip(),
            "verified_by": str(payload.get("verified_by") or "").strip(),
            "cycles": cycles,
            "goal": str(payload.get("goal") or "通过手画时序图理解该 Verilog 模块的逐拍行为。").strip(),
            "instructions": str(payload.get("instructions") or "先推演每个 REG 上升沿更新后的值，再画出组合 WIRE。").strip(),
            "verilog": verilog,
            "signals": norm_sigs,
            "cycle_notes": {str(k): str(v) for k, v in (payload.get("cycle_notes") or {}).items()},
            "thinking_questions": payload.get("thinking_questions") or [],
            "source": str(payload.get("source") or "custom"),
            "created_at": now_iso(),
        }
        tasks.append(new_task)
        write_json(DATA_FILES["fpga_tasks"], ft_data)
        return {"ok": True, "task": new_task, "version": compute_data_version()}


def handle_fpga_generate(payload: dict[str, Any]) -> dict[str, Any]:
    topic = str(payload.get("topic_or_code") or "").strip()
    cycles = max(6, min(20, int(payload.get("cycles") or 12)))
    if not topic:
        raise ValueError("请输入你想练习的 FPGA 主题，或粘贴一段 Verilog 代码")
    cfg = read_json(AI_CONFIG_FILE, dict(qa_engine.DEFAULT_AI_CONFIG))
    generated = qa_engine.generate_fpga_timing_task(cfg, topic, cycles=cycles)
    return handle_fpga_task_create(generated)


def handle_pcb_attempt(payload: dict[str, Any]) -> dict[str, Any]:
    drill_id = str(payload.get("drill_id") or "").strip()
    if not drill_id:
        raise ValueError("缺少 drill_id")
    with DATA_LOCK:
        pp = read_json(DATA_FILES["pcb_progress"], {"attempts": {}, "checklist_done": {}, "submissions": [], "reviews": [], "next_sub_id": 1})
        att = {
            "drill_id": drill_id,
            "status": str(payload.get("status") or "in_progress"),
            "score": int(payload.get("score") or 0),
            "found_bugs": payload.get("found_bugs") or [],
            "answers": payload.get("answers") or {},
            "note": str(payload.get("note") or ""),
            "updated_at": now_iso(),
        }
        pp.setdefault("attempts", {})[drill_id] = att

        ai_prompt = ""
        sub_id = ""
        if payload.get("send_to_mentor"):
            nid = int(pp.get("next_sub_id", len(pp.get("submissions", [])) + 1))
            sub_id = f"PSUB-{nid:04d}"
            pp.setdefault("submissions", []).append(
                {
                    "id": sub_id,
                    "drill_id": drill_id,
                    "score": att["score"],
                    "note": att["note"],
                    "submitted_at": now_iso(),
                    "status": "pending_review",
                }
            )
            pp["next_sub_id"] = nid + 1
            ai_prompt = f"我刚在 HW-LAB「📐 PCB 绘图」提交了 {drill_id} 的审图心得/疑问（{sub_id}），请帮我点评并结合我的 81 路功率板 / Zynq 核心板讲讲实操！"

        write_json(DATA_FILES["pcb_progress"], pp)
        if payload.get("send_to_mentor"):
            regenerate_ai_summary()
        return {"ok": True, "submission_id": sub_id, "ai_prompt": ai_prompt, "version": compute_data_version()}


def handle_pcb_checklist(payload: dict[str, Any]) -> dict[str, Any]:
    with DATA_LOCK:
        pp = read_json(DATA_FILES["pcb_progress"], {"attempts": {}, "checklist_done": {}, "submissions": [], "reviews": [], "next_sub_id": 1})
        if payload.get("reset_all"):
            pp["checklist_done"] = {}
        else:
            iid = str(payload.get("item_id") or "").strip()
            if not iid:
                raise ValueError("缺少 item_id")
            pp.setdefault("checklist_done", {})[iid] = bool(payload.get("done", False))
        write_json(DATA_FILES["pcb_progress"], pp)
        return {"ok": True, "version": compute_data_version()}


class HWLabHandler(BaseHTTPRequestHandler):
    server_version = "HWLab/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        # Keep daemon stdout clean and concise
        pass

    def _send_json(self, obj: Any, status: int = HTTPStatus.OK) -> None:
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self._send_json({"ok": True, "version": compute_data_version(), "time": now_iso()})
            return

        if path == "/api/version":
            self._send_json({"version": compute_data_version(), "time": now_iso()})
            return

        if path == "/api/state":
            self._send_json(build_full_state())
            return

        if path == "/api/latest-markdown":
            with DATA_LOCK:
                regenerate_ai_summary()
                text = LATEST_AI_MD.read_text(encoding="utf-8") if LATEST_AI_MD.exists() else ""
            self._send_json({"markdown": text, "path": str(LATEST_AI_MD)})
            return

        if path == "/api/qa/config":
            self._send_json({"ok": True, "config": get_public_ai_config()})
            return

        if path == "/api/note":
            qs = parse_qs(parsed.query)
            raw_name = (qs.get("name") or [""])[0]
            try:
                name, note_path = _resolve_note_path(raw_name, auto_ext=False)
            except ValueError as exc:
                self._send_json({"ok": False, "error": str(exc)}, HTTPStatus.BAD_REQUEST)
                return
            if not note_path.is_file():
                self._send_json({"ok": False, "error": "未找到笔记"}, HTTPStatus.NOT_FOUND)
                return
            md_text = note_path.read_text(encoding="utf-8")
            st = note_path.stat()
            self._send_json(
                {
                    "ok": True,
                    "name": name,
                    "title": _extract_note_title(md_text, note_path.stem),
                    "updated_at": datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M"),
                    "char_count": len(md_text),
                    "markdown": md_text,
                }
            )
            return

        # Serve static files
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        file_path = (STATIC_DIR / rel).resolve()
        if not str(file_path).startswith(str(STATIC_DIR.resolve())) or not file_path.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "Not Found")
            return

        ctype, _ = mimetypes.guess_type(str(file_path))
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype = f"{ctype}; charset=utf-8"

        content = file_path.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)

    def _handle_qa_ask_stream(self, payload: dict[str, Any]) -> None:
        user_msg = (payload.get("message") or "").strip()
        if not user_msg:
            self._send_json({"ok": False, "error": "问题不能为空"}, HTTPStatus.BAD_REQUEST)
            return
        context = payload.get("context") or {}
        spoiler_free = bool(payload.get("spoiler_free", True))

        with DATA_LOCK:
            cfg = read_json(AI_CONFIG_FILE, dict(qa_engine.DEFAULT_AI_CONFIG))
            qa_data = read_json(DATA_FILES["qa_history"], {"next_msg_id": 1, "messages": []})
            next_mid = int(qa_data.get("next_msg_id", len(qa_data.get("messages", [])) + 1))
            user_mid = f"QA-{next_mid:04d}"
            asst_mid = f"QA-{next_mid + 1:04d}"
            ctx_label = context.get("label") or context.get("question_id") or context.get("concept_id") or ""
            user_record = {
                "id": user_mid,
                "role": "user",
                "content": user_msg,
                "context_label": ctx_label,
                "needs_mentor": False,
                "created_at": now_iso(),
            }
            history_snapshot = list(qa_data.get("messages", []))
            qa_data["messages"].append(user_record)
            qa_data["next_msg_id"] = next_mid + 2
            write_json(DATA_FILES["qa_history"], qa_data)
            state_snapshot = build_full_state()

        use_llm = qa_engine.is_llm_configured(cfg)

        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        def emit(obj: dict[str, Any]) -> None:
            chunk = f"data: {json.dumps(obj, ensure_ascii=False)}\n\n".encode("utf-8")
            self.wfile.write(chunk)
            self.wfile.flush()

        full_text = ""
        source = "llm" if use_llm else "local"
        matched_concept_id = ""

        try:
            if use_llm:
                emit({"type": "meta", "mode": "llm", "provider": cfg.get("provider"), "model": cfg.get("model"), "user_msg_id": user_mid, "asst_msg_id": asst_mid})
                msgs = qa_engine.build_tutor_messages(user_msg, context, state_snapshot, history_snapshot, spoiler_free=spoiler_free)
                for piece in qa_engine.stream_openai_compatible(cfg, msgs):
                    full_text += piece
                    emit({"type": "chunk", "text": piece})
                if not full_text.strip():
                    full_text = "（模型未返回内容，请检查模型配置或重试）"
                    emit({"type": "chunk", "text": full_text})
            else:
                local_res = qa_engine.answer_locally(user_msg, context, state_snapshot, spoiler_free=spoiler_free)
                full_text = local_res["reply"]
                source = local_res["source"]
                matched_concept_id = local_res.get("matched_concept_id", "")
                emit({"type": "meta", "mode": "local", "source": source, "matched_concept_id": matched_concept_id, "user_msg_id": user_mid, "asst_msg_id": asst_mid})
                emit({"type": "chunk", "text": full_text})
        except Exception as exc:
            # Graceful fallback to local answer if online API fails
            local_fb = qa_engine.answer_locally(user_msg, context, state_snapshot, spoiler_free=spoiler_free)
            full_text = f"⚠️ **在线模型调用失败**：{exc}\n\n已自动切换本地兜底答复：\n\n{local_fb['reply']}"
            source = "local_fallback"
            matched_concept_id = local_fb.get("matched_concept_id", "")
            emit({"type": "chunk", "text": full_text})

        with DATA_LOCK:
            qa_data = read_json(DATA_FILES["qa_history"], {"next_msg_id": 1, "messages": []})
            qa_data["messages"].append(
                {
                    "id": asst_mid,
                    "role": "assistant",
                    "source": source,
                    "reply_to": user_mid,
                    "matched_concept_id": matched_concept_id,
                    "content": full_text,
                    "created_at": now_iso(),
                }
            )
            write_json(DATA_FILES["qa_history"], qa_data)
            ver = compute_data_version()

        try:
            emit({"type": "done", "user_msg_id": user_mid, "asst_msg_id": asst_mid, "source": source, "matched_concept_id": matched_concept_id, "version": ver})
        except Exception:
            pass

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        try:
            payload = self._read_json_body()
            if path == "/api/qa/ask-stream":
                self._handle_qa_ask_stream(payload)
                return
            if path == "/api/submit":
                res = handle_submit(payload)
            elif path == "/api/draft":
                res = handle_save_draft(payload)
            elif path == "/api/project-checklist":
                res = handle_project_update(payload)
            elif path == "/api/weakness-status":
                res = handle_weakness_status(payload)
            elif path == "/api/plan-update":
                res = handle_plan_update(payload)
            elif path == "/api/qa/config":
                res = handle_qa_config_save(payload)
            elif path == "/api/qa/test":
                cfg = read_json(AI_CONFIG_FILE, dict(qa_engine.DEFAULT_AI_CONFIG))
                # Allow testing unsaved form inputs too
                test_cfg = {**cfg, **{k: v for k, v in payload.items() if k in ("provider", "base_url", "model", "proxy_mode", "proxy_url")}}
                if payload.get("api_key"):
                    test_cfg["api_key"] = str(payload["api_key"]).strip()
                res = qa_engine.test_llm_connection(test_cfg)
            elif path == "/api/qa/escalate":
                res = handle_qa_escalate(payload)
            elif path == "/api/qa/clear":
                res = handle_qa_clear()
            elif path == "/api/note/save":
                res = handle_note_save(payload)
            elif path == "/api/note/create":
                res = handle_note_create(payload)
            elif path == "/api/note/append":
                res = handle_note_append(payload)
            elif path == "/api/note/rename":
                res = handle_note_rename(payload)
            elif path == "/api/note/delete":
                res = handle_note_delete(payload)
            elif path == "/api/fpga/draft":
                res = handle_fpga_draft(payload)
            elif path == "/api/fpga/submit":
                res = handle_fpga_submit(payload)
            elif path == "/api/fpga/task/create":
                res = handle_fpga_task_create(payload)
            elif path == "/api/fpga/generate":
                res = handle_fpga_generate(payload)
            elif path == "/api/pcb/attempt":
                res = handle_pcb_attempt(payload)
            elif path == "/api/pcb/checklist":
                res = handle_pcb_checklist(payload)
            elif path == "/api/mentor/apply":
                res = handle_mentor_apply(payload)
            else:
                self._send_json({"ok": False, "error": "未知接口"}, HTTPStatus.NOT_FOUND)
                return
            self._send_json(res)
        except ValueError as exc:
            self._send_json({"ok": False, "error": str(exc)}, HTTPStatus.BAD_REQUEST)
        except Exception as exc:
            self._send_json({"ok": False, "error": f"服务器内部错误: {exc}"}, HTTPStatus.INTERNAL_SERVER_ERROR)


def main() -> None:
    parser = argparse.ArgumentParser(description="HW-LAB Local Training Platform Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()

    ensure_data_files()
    httpd = ThreadingHTTPServer((args.host, args.port), HWLabHandler)
    print(f"[HW-LAB] Running at http://{args.host}:{args.port} (Data dir: {DATA_DIR})", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
