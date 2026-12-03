"""
Neural Collaborative Filtering (NCF) model — single source of truth.

Shared by training (pipelines/training/train_ncf.py), Redis precompute
(pipelines/training/sync_redis_store.py) and online serving (apps/api).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Union

import torch
from torch import nn


class NCF(nn.Module):
    """Dual embedding (user, item) -> MLP -> sigmoid interaction probability."""

    def __init__(self, num_users: int, num_items: int, emb_size: int = 64, hidden_dim: int = 128):
        super().__init__()
        self.num_users = num_users
        self.num_items = num_items
        self.emb_size = emb_size

        self.u_emb = nn.Embedding(num_users, emb_size)
        self.i_emb = nn.Embedding(num_items, emb_size)
        self.fc = nn.Sequential(
            nn.Linear(emb_size * 2, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, 1),
            nn.Sigmoid(),
        )
        self._init_weights()

    def _init_weights(self) -> None:
        nn.init.normal_(self.u_emb.weight, std=0.01)
        nn.init.normal_(self.i_emb.weight, std=0.01)
        for layer in self.fc:
            if isinstance(layer, nn.Linear):
                nn.init.xavier_uniform_(layer.weight)
                nn.init.zeros_(layer.bias)

    def forward(self, u: torch.Tensor, i: torch.Tensor) -> torch.Tensor:
        x = torch.cat([self.u_emb(u), self.i_emb(i)], dim=-1)
        return self.fc(x).squeeze(-1)


@dataclass
class NCFBundle:
    """A loaded checkpoint: model in eval mode plus its id mappings."""

    model: NCF
    user2idx: Dict[int, int] = field(default_factory=dict)
    item2idx: Dict[str, int] = field(default_factory=dict)
    idx2item: Dict[int, str] = field(default_factory=dict)

    @torch.inference_mode()
    def top_k_for_user(self, user_id: int, top_k: int = 10) -> List[Dict[str, Any]]:
        """Scores every item for one user and returns the top-K as {item, score}."""
        if user_id not in self.user2idx:
            return []
        total_items = len(self.item2idx)
        u_idx = torch.full((total_items,), self.user2idx[user_id], dtype=torch.long)
        i_idx = torch.arange(total_items, dtype=torch.long)

        scores = self.model(u_idx, i_idx)
        top_indices = torch.topk(scores, min(top_k, total_items)).indices.tolist()
        return [
            {"item": self.idx2item[i], "score": round(float(scores[i]), 4)}
            for i in top_indices
            if i in self.idx2item
        ]


def load_ncf_checkpoint(path: Union[str, Path]) -> NCFBundle:
    """Loads a checkpoint written by train_ncf.NCFTrainingPipeline.save_checkpoint."""
    ckpt = torch.load(Path(path), map_location="cpu", weights_only=False)

    user2idx: Dict[int, int] = {}
    for k, v in ckpt.get("user2idx", {}).items():
        try:
            user2idx[int(k)] = int(v)
        except ValueError:
            continue
    item2idx = {str(k): int(v) for k, v in ckpt.get("item2idx", {}).items()}
    idx2item = {v: k for k, v in item2idx.items()}

    meta = ckpt.get("metadata", {})
    model = NCF(
        num_users=max(user2idx.values()) + 1,
        num_items=max(item2idx.values()) + 1,
        emb_size=int(meta.get("emb_size", 64)),
        hidden_dim=int(meta.get("hidden_dim", 128)),
    )
    model.load_state_dict(ckpt["model"])
    model.eval()
    return NCFBundle(model=model, user2idx=user2idx, item2idx=item2idx, idx2item=idx2item)
