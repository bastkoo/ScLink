<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class SocialTest extends TestCase
{
    use DatabaseTransactions;

    public function test_yearly_tags_and_related_posts(): void
    {
        $this->actingAs(User::factory()->create()->refresh());
        $tag = 'toán'.bin2hex(random_bytes(3));
        $other = 'học'.bin2hex(random_bytes(3));
        $content = "#$tag #".mb_strtoupper($tag)." #$other";
        $this->postJson('/api/v1/posts', ['type'=>'qa','grade'=>7,'subject_code'=>'math','content'=>$content])->assertCreated();
        $this->postJson('/api/v1/posts', ['type'=>'chat','content'=>'SL1:'.json_encode([['t',"#$tag",1],['m',"#$other"]])])->assertCreated();
        $hidden = \App\Models\Post::create(['user_id'=>User::factory()->create()->id,'post_type'=>'qa','content'=>$content,'status'=>'hidden']);
        $old = \App\Models\Post::create(['user_id'=>$hidden->user_id,'post_type'=>'qa','content'=>$content]);
        $old->created_at = now()->subYears(2);
        $old->save();
        $this->getJson('/api/v1/hashtags?tag='.urlencode($tag))->assertOk()
            ->assertJsonPath('channels.qa',1)->assertJsonPath('channels.chat',1)
            ->assertJsonPath('related.0.tag',$other)->assertJsonPath('related.0.shared',1);
        $this->getJson('/api/v1/posts?type=qa&q='.urlencode('#'.$tag))->assertJsonCount(1,'items');
    }

    public function test_bell_counts_unread_across_pages_and_accounts(): void
    {
        $owner = User::factory()->create()->refresh();
        $other = User::factory()->create()->refresh();
        $post = $owner->posts()->create(['post_type'=>'chat','content'=>'test']);
        for ($i=0;$i<17;$i++) {
            $last=$post->comments()->create(['user_id'=>$other->id,'content'=>'test']);
        }
        $url='/api/v1/me/notifications/read';
        $one=['kind'=>'comment','event'=>$last->id];
        $this->actingAs($other)->postJson($url,$one)->assertOk();
        $this->actingAs($owner)->getJson('/api/v1/me/inbox')->assertJsonPath('notificationUnread',17);
        $this->postJson($url,$one)->assertOk();
        $this->postJson($url,$one)->assertOk();
        $this->getJson('/api/v1/me/inbox')->assertJsonPath('notificationUnread',16)->assertJsonPath('notifications.0.is_read',true);
        $this->postJson($url,['all'=>'1'])->assertOk();
        $this->getJson('/api/v1/me/inbox')->assertJsonPath('notificationUnread',0);
    }

    public function test_hearts_are_unique_and_reward_posts_and_answers_once(): void
    {
        $a = User::factory()->create()->refresh();
        $b = User::factory()->create()->refresh();
        $post = $a->posts()->create(['post_type' => 'qa', 'content' => 'test']);
        $answer = $post->comments()->create(['user_id' => $a->id, 'content' => 'answer']);
        $postUrl = "/api/v1/posts/$post->id/like";
        $url = "/api/v1/comments/$answer->id/like";
        $this->actingAs($a)->putJson($url)->assertForbidden();
        $this->putJson($postUrl)->assertForbidden();
        $this->actingAs($b)->putJson($postUrl)->assertOk();
        $signal = $this->putJson($url)->assertOk()->headers->get('X-Activity');
        $key = $this->actingAs($a)->withHeader('X-Live-Session','1')->getJson('/api/v1/auth/session')->headers->get('X-Activity-Key');
        [$salt, $tag] = explode('.', $signal);
        $this->assertSame(hash_hmac('sha256', $salt, $key), $tag);
        $this->actingAs($b);
        $this->putJson($url)->assertJsonPath('likes', 1);
        $this->getJson("/api/v1/profiles/$a->id")->assertJsonPath('hearts', 2)
            ->assertJsonPath('activity.'.now('Asia/Ho_Chi_Minh')->toDateString(), 1);
        $this->actingAs($a)->getJson('/api/v1/me/inbox')->assertJsonCount(2,'notifications')
            ->assertJsonFragment(['actor'=>$b->username,'comment_id'=>$answer->id]);
        $this->actingAs($b)->deleteJson($url)->assertOk();
        $this->getJson("/api/v1/profiles/$a->id")->assertJsonPath('hearts', 2);
    }

    public function test_mentions_and_context_and_cursor(): void
    {
        $a = User::factory()->create(['username'=>'tag_'.bin2hex(random_bytes(4))])->refresh();
        $b = User::factory()->create()->refresh();
        $this->actingAs($b);
        $id = $this->postJson('/api/v1/posts', ['type'=>'chat','content'=>"@$a->username @$a->username"])->assertCreated()->json('id');
        $base = "/api/v1/posts/$id/comments";
        $root = $this->postJson($base,['content'=>'first'])->assertCreated()->json('id');
        $reply = $this->postJson($base,['parent_id'=>$root,'content'=>'SL1:'.json_encode([['t',"@$a->username",1]])])
            ->assertCreated()->json('id');
        $this->getJson("$base/$reply/context")->assertOk()->assertJsonCount(2)->assertJsonPath('1.id',$reply);
        $this->actingAs($a)->getJson('/api/v1/me/inbox')->assertJsonCount(2,'notifications')
            ->assertJsonFragment(['kind'=>'mention','actor'=>$b->username,'comment_id'=>$reply]);
        $post = $a->posts()->create(['post_type'=>'qa','content'=>'hello']);
        for ($i=0; $i<31; $i++) {
            $post->comments()->create(['user_id'=>$b->id,'content'=>'hello']);
        }
        $query = '';
        $keys = [];
        foreach ([15,15,3] as $count) {
            $items = $this->getJson('/api/v1/me/inbox'.$query)->assertOk()->assertJsonCount($count,'notifications')->json('notifications');
            foreach ($items as $item) $keys[] = $item['kind'].$item['event'];
            $last = end($items);
            $query = '?'.http_build_query(['before'=>$last['happened'],'kind'=>$last['kind'],'event'=>$last['event']]);
        }
        $this->assertCount(33,array_unique($keys));
    }
}
