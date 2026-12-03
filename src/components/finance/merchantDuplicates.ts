// Merchants that look like one under different names - "Tesco", "TESCO Ltd",
// "Tescos", "Tesco Express" - to suggest merging. Mirrors the app's
// MerchantDuplicates.swift. Names are compared as their words, lowercased,
// without a plural or possessive "s" and without words such as "Ltd" that
// say nothing about who it is. Two are alike when their words are the same,
// one's are the start of the other's, or they're a letter apart; alike ones
// are grouped through each other.
import type { Merchant } from "./api"

// Words that don't tell one merchant from another.
const FILLER = new Set(["ltd", "limited", "plc", "uk", "the", "inc", "llc", "co", "com", "www", "store", "shop"])

export function words(name: string): string[] {
    return (
        name
            .normalize("NFD")
            .replace(/\p{M}/gu, "")
            .toLowerCase()
            .split(/[^\p{L}\p{N}]+/u)
            .filter((word) => word.length > 0)
            // Tescos, Sainsburys
            .map((word) => (word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word))
            .filter((word) => word !== "s" && !FILLER.has(word))
    )
}

// Levenshtein, for names a typo apart.
export function distance(a: string, b: string): number {
    if (!a.length) {
        return b.length
    }
    if (!b.length) {
        return a.length
    }
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
        const current = [i]
        for (let j = 1; j <= b.length; j++) {
            current[j] =
                a[i - 1] === b[j - 1] ? previous[j - 1] : 1 + Math.min(previous[j - 1], previous[j], current[j - 1])
        }
        previous = current
    }
    return previous[b.length]
}

function wordsAlike(a: string[], b: string[]): boolean {
    if (!a.length || !b.length) {
        return false
    }
    const [short, long] = a.length <= b.length ? [a, b] : [b, a]
    if (short.every((word, i) => long[i] === word) && short.join("").length >= 3) {
        return true
    }
    const x = a.join("")
    const y = b.join("")
    return Math.min(x.length, y.length) >= 5 && Math.abs(x.length - y.length) <= 1 && distance(x, y) <= 1
}

export function alike(a: string, b: string): boolean {
    return wordsAlike(words(a), words(b))
}

const byName = (a: Merchant, b: Merchant) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })

export function duplicateGroups(merchants: Merchant[]): Merchant[][] {
    const keys = merchants.map((m) => words(m.name))
    const parent = merchants.map((_, i) => i)
    const root = (index: number): number => {
        while (parent[index] !== index) {
            parent[index] = parent[parent[index]]
            index = parent[index]
        }
        return index
    }
    for (let i = 0; i < merchants.length; i++) {
        for (let j = i + 1; j < merchants.length; j++) {
            if (wordsAlike(keys[i], keys[j])) {
                parent[root(j)] = root(i)
            }
        }
    }
    const grouped = new Map<number, Merchant[]>()
    merchants.forEach((merchant, i) => grouped.set(root(i), [...(grouped.get(root(i)) ?? []), merchant]))
    return Array.from(grouped.values())
        .filter((group) => group.length > 1)
        .map((group) => [...group].sort(byName))
        .sort((a, b) => byName(a[0], b[0]))
}
