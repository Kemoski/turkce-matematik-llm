"""Uzlaşma: iki bağımsız yöntemin (CoT ve PAL) cevabı sayısal toleransla aynı mı?"""
from cozucu.cevap import esit_mi


def uzlasiyor_mu(cot_cevap: float | None, pal_cevap: float | None) -> bool:
    """u = 1 ⇔ iki cevap da var ve göreli toleransla eşit."""
    return esit_mi(cot_cevap, pal_cevap)
