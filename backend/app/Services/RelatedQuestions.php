<?php

namespace App\Services;

use App\Models\Post;
use Illuminate\Support\Str;

class RelatedQuestions
{
    private const STOP = 'ai anh ban bai bang biet cach cac cai can cau cho co cua cung da dang day de den do duoc em gi giup hay hoi khong la lam minh moi mot nao nay nhe nhu nhung o phai sao se su tai the thi tim toi trong tu va vay ve voi xin';

    // Expand only specific terms. Broad subject names alone should not dominate.
    private const TOPICS = [
        ['luong giac', 'sin', 'cos', 'tan', 'cot', 'cosin', 'sinus'],
        ['dao ham', 'vi phan', 'derivative'],
        ['gioi han', 'lim', 'limit'],
        ['tich phan', 'nguyen ham', 'int', 'integral'],
        ['bac hai', 'biet thuc', 'delta', 'quadratic'],
        ['can bac hai', 'can thuc', 'sqrt'],
        ['logarit', 'logarithm', 'log', 'ln'],
        ['pitago', 'pythagore', 'pythagoras', 'tam giac vuong'],
        ['xac suat', 'probability', 'bien co'],
        ['ma tran', 'matrix', 'pmatrix', 'bmatrix'],
        ['dong luc hoc', 'dinh luat newton', 'luc ma sat', 'gia toc'],
        ['dong dien', 'dien tro', 'hieu dien the', 'dinh luat ohm'],
        ['axit', 'acid', 'bazo', 'trung hoa'],
        ['quang hop', 'photosynthesis', 'diep luc'],
        ['qua khu don', 'simple past', 'past simple'],
        ['hien tai hoan thanh', 'present perfect'],
        ['cau bi dong', 'passive voice'],
    ];

    private function plain(Post $post): string
    {
        $body = $post->content;
        if (str_starts_with($body, 'SL1:')) {
            $parts = json_decode(substr($body, 4), true, 8);
            if (is_array($parts)) {
                $body = '';
                foreach ($parts as $part) {
                    if (is_array($part) && is_string($part[1] ?? null)) {
                        $body .= match ($part[0] ?? '') {
                            't' => $part[1],
                            'm' => ' $'.$part[1].'$ ',
                            default => ' ',
                        };
                    }
                }
            }
        }

        return trim(preg_replace('/\s+/u', ' ', $post->title.' '.$body));
    }

    private function features(string $text): array
    {
        $text = strtolower(Str::ascii($text, 'vi'));
        preg_match_all('/[a-z]{2,48}/', $text, $tokens);
        $words = array_values(array_diff($tokens[0], explode(' ', self::STOP)));
        $features = [];
        foreach ($words as $i => $word) {
            $features['w:'.$word] = 1;
            if ($i > 0) {
                $features['p:'.$words[$i - 1].' '.$word] = 4;
            }
        }
        preg_match_all('/\\\\(frac|sqrt|int|sum|lim|sin|cos|tan|log|ln|prod|infty|vec)\b/', $text, $commands);
        foreach ($commands[1] as $command) {
            $features['m:'.$command] = 2;
        }
        preg_match_all('/\$([^$]{2,500})\$/', $text, $formulas);
        foreach ($formulas[1] as $formula) {
            $features['f:'.preg_replace('/\s+/', '', $formula)] = 6;
        }

        $normalized = ' '.implode(' ', $tokens[0]).' ';
        $expanded = [];
        foreach (self::TOPICS as $id => $aliases) {
            foreach ($aliases as $alias) {
                if (str_contains($normalized, ' '.$alias.' ')) {
                    $features['topic:'.$id] = 5;
                    $expanded = array_merge($expanded, explode(' ', implode(' ', $aliases)));
                    break;
                }
            }
        }

        return [$features, array_unique(array_merge($expanded, $words))];
    }

    public function forPost(Post $post): array
    {
        return ReadCache::get('feed', 'related:'.$post->id, 1800, fn () => $this->rank($post));
    }

    private function rank(Post $post): array
    {
        [$source, $words] = $this->features($this->plain($post));
        if (! $source) {
            return [];
        }

        // Bound the PHP ranking pass. PostgreSQL first filters on Vietnamese words or math commands.
        $query = Post::where('post_type', 'qa')->where('status', 'published')->whereKeyNot($post->id);
        if ($words) {
            $terms = implode(' | ', array_slice($words, 0, 40));
            $vector = "to_tsvector('simple', translate(lower(coalesce(title, '') || ' ' || content),
                'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ',
                'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'))";
            $query->whereRaw("$vector @@ to_tsquery('simple', ?)", [$terms])
                ->orderByRaw("ts_rank($vector, to_tsquery('simple', ?)) DESC", [$terms]);
        } else {
            $query->where(fn ($q) => $q->where('content', 'like', '%$%')->orWhere('content', 'like', '%"m",%'));
        }

        $candidates = $query->latest('id')->limit(150)->get(['id', 'title', 'content']);
        $ranked = [];
        foreach ($candidates as $candidate) {
            $text = $this->plain($candidate);
            [$features] = $this->features($text);
            $shared = array_intersect_key($source, $features);
            $weight = array_sum($shared);
            // A single ordinary word is too weak to recommend a different question.
            if ($weight < 2 && ! ($weight === 1 && count($source) === 1)) {
                continue;
            }
            $score = $weight / sqrt(array_sum($source) * array_sum($features));
            if ($score < 0.085 && $weight < 6) {
                continue;
            }
            $ranked[] = ['id' => $candidate->id, 'excerpt' => Str::limit($text, 210), 'score' => $score];
        }
        usort($ranked, fn ($a, $b) => $b['score'] <=> $a['score'] ?: $b['id'] <=> $a['id']);

        return array_map(fn ($row) => ['id' => $row['id'], 'excerpt' => $row['excerpt']], array_slice($ranked, 0, 10));
    }
}
