<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('grades', function (Blueprint $table) {
            $table->smallInteger('grade')->primary();
            $table->string('name', 20);
        });
        Schema::create('subjects', function (Blueprint $table) {
            $table->string('code', 32)->primary();
            $table->string('name', 100)->unique();
        });
        Schema::create('grade_subjects', function (Blueprint $table) {
            $table->smallInteger('grade');
            $table->string('subject_code', 32);
            $table->primary(['grade', 'subject_code']);
            $table->foreign('grade')->references('grade')->on('grades');
            $table->foreign('subject_code')->references('code')->on('subjects');
        });

        // Chương trình GDPT tổng thể, mục IV. Include elective subjects for Q&A.
        $subjects = [
            'math' => ['Toán', 1, 12],
            'vietnamese' => ['Tiếng Việt', 1, 5],
            'literature' => ['Ngữ văn', 6, 12],
            'language_1' => ['Ngoại ngữ 1 (Tiếng Anh, …)', 1, 12],
            'ethics' => ['Đạo đức', 1, 5],
            'nature_society' => ['Tự nhiên và Xã hội', 1, 3],
            'primary_science' => ['Khoa học', 4, 5],
            'history_geography' => ['Lịch sử và Địa lí', 4, 9],
            'primary_technology' => ['Tin học và Công nghệ', 3, 5],
            'civics' => ['Giáo dục công dân', 6, 9],
            'natural_science' => ['Khoa học tự nhiên', 6, 9],
            'history' => ['Lịch sử', 10, 12],
            'geography' => ['Địa lí', 10, 12],
            'physics' => ['Vật lí', 10, 12],
            'chemistry' => ['Hóa học', 10, 12],
            'biology' => ['Sinh học', 10, 12],
            'economics_law' => ['Giáo dục kinh tế và pháp luật', 10, 12],
            'informatics' => ['Tin học', 6, 12],
            'technology' => ['Công nghệ', 6, 12],
            'defense' => ['Giáo dục quốc phòng và an ninh', 10, 12],
            'music' => ['Âm nhạc', 1, 12],
            'art' => ['Mĩ thuật', 1, 12],
            'pe' => ['Giáo dục thể chất', 1, 12],
            'experience' => ['Hoạt động trải nghiệm', 1, 5],
            'career' => ['Hoạt động trải nghiệm, hướng nghiệp', 6, 12],
            'local' => ['Giáo dục địa phương', 6, 12],
            'language_2' => ['Ngoại ngữ 2', 6, 12],
            'minority_language' => ['Tiếng dân tộc thiểu số', 1, 12],
        ];
        foreach (range(1, 12) as $grade) {
            DB::table('grades')->insert(['grade' => $grade, 'name' => "Lớp $grade"]);
        }
        $links = [];
        foreach ($subjects as $code => [$name,$from,$to]) {
            DB::table('subjects')->insert(compact('code', 'name'));
            foreach (range($from, $to) as $grade) {
                $links[] = ['grade' => $grade, 'subject_code' => $code];
            }
        }
        DB::table('grade_subjects')->insert($links);

        Schema::table('posts', function (Blueprint $table) {
            $table->smallInteger('grade')->nullable();
            $table->string('subject_code', 32)->nullable();
            $table->foreign(['grade', 'subject_code'])->references(['grade', 'subject_code'])->on('grade_subjects');
        });
        DB::statement("ALTER TABLE posts ADD CONSTRAINT posts_question_pair CHECK (
            (grade IS NULL AND subject_code IS NULL) OR
            (post_type = 'qa' AND grade IS NOT NULL AND subject_code IS NOT NULL))");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE posts DROP CONSTRAINT posts_question_pair');
        Schema::table('posts', function (Blueprint $table) {
            $table->dropForeign(['grade', 'subject_code']);
            $table->dropColumn(['grade', 'subject_code']);
        });
        Schema::dropIfExists('grade_subjects');
        Schema::dropIfExists('subjects');
        Schema::dropIfExists('grades');
    }
};
