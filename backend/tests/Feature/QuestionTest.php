<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class QuestionTest extends TestCase
{
    use DatabaseTransactions;

    public function test_ranked_questions_ignore_private_and_unrelated_content(): void
    {
        $user = User::factory()->create();
        $create = fn ($content, $type = 'qa', $status = 'published') => $user->posts()->create([
            'post_type' => $type, 'status' => $status, 'content' => $content,
        ]);
        $source = $create('Đạo hàm của hàm số lượng giác');
        $best = $create('SL1:[["t","Dao ham cua ham so luong giac",1],["i",0,40]]');
        $wrong = $create('Giúp mình về lịch sử thế giới');
        $hidden = $create($source->content, 'qa', 'hidden');
        $chat = $create($source->content, 'chat');
        $secret = $create($source->content, 'confession');
        foreach (range(1, 12) as $n) {
            $create("Đạo hàm đa thức câu $n");
        }
        $result = $this->getJson('/api/v1/questions/'.$source->id)->assertOk()
            ->assertJsonPath('question.id', $source->id)->assertJsonCount(10, 'related')
            ->assertJsonPath('related.0.id', $best->id);
        $this->assertEmpty(array_intersect(array_column($result->json('related'), 'id'),
            [$source->id, $wrong->id, $hidden->id, $chat->id, $secret->id]));
        foreach ([$hidden, $chat, $secret] as $post) {
            $this->getJson('/api/v1/questions/'.$post->id)->assertNotFound();
        }
    }

    public function test_inline_math_is_matched_to_plain_latex(): void
    {
        $user = User::factory()->create();
        $formula = '\sqrt{x^2+837}';
        $source = $user->posts()->create(['post_type' => 'qa', 'content' => 'SL1:'.json_encode([['m', $formula]])]);
        $other = $user->posts()->create(['post_type' => 'qa', 'content' => 'Tính $'.$formula.'$']);
        $this->getJson('/api/v1/questions/'.$source->id)->assertOk()->assertJsonPath('related.0.id', $other->id);
    }

    public function test_related_topics_can_match_without_identical_words(): void
    {
        $user = User::factory()->create();
        $a = $user->posts()->create(['post_type' => 'qa', 'content' => 'Công thức lượng giác']);
        $b = $user->posts()->create(['post_type' => 'qa', 'content' => 'Tính $\sin{x}+\cos{x}$']);
        $result = $this->getJson('/api/v1/questions/'.$a->id)->assertOk();
        $this->assertContains($b->id, array_column($result->json('related'), 'id'));
    }
}
