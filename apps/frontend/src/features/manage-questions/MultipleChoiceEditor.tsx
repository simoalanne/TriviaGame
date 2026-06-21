"use client";

import type { QuestionCardInput } from "@packages/contracts";
import { ChipPicker, Field } from "@/components";
import QuestionEntryEditorLayout from "./QuestionEntryEditorLayout";
import { useQuestionEditorArrowNavigation } from "./useQuestionEditorArrowNavigation";

type MultipleChoiceQuestionCardInput = Extract<
	QuestionCardInput,
	{ format: "MULTIPLE_CHOICE" }
>;

type MultipleChoiceEditorProps = {
	card: MultipleChoiceQuestionCardInput;
	entryIndex: number;
	getFieldError: (...prefix: Array<string | number>) => string | undefined;
	isSubmitting: boolean;
	open: boolean;
	onEntryAnswerChange: (entryIndex: number, answer: string) => void;
	onEntryExplanationChange: (entryIndex: number, value: string) => void;
	onEntryTextChange: (entryIndex: number, value: string) => void;
};

export default function MultipleChoiceEditor({
	card,
	entryIndex,
	getFieldError,
	isSubmitting,
	open,
	onEntryAnswerChange,
	onEntryExplanationChange,
	onEntryTextChange,
}: MultipleChoiceEditorProps) {
	const entry = card.entries[entryIndex];

	useQuestionEditorArrowNavigation(open);

	if (!entry) {
		return null;
	}

	return (
		<QuestionEntryEditorLayout
			entryIndex={entryIndex}
			explanation={entry.explanation}
			getFieldError={getFieldError}
			onEntryExplanationChange={onEntryExplanationChange}
			onEntryTextChange={onEntryTextChange}
			prompt={card.prompt}
			text={entry.text}
		>
			<Field
				error={getFieldError("entries", entryIndex, "answer")}
				label="Correct choice"
			>
				<ChipPicker
					disabled={isSubmitting}
					onChange={(answer) => onEntryAnswerChange(entryIndex, answer)}
					options={card.choices.map((choice, choiceIndex) => ({
						label: choice || `Choice ${choiceIndex + 1}`,
						value: choice,
					}))}
					value={entry.answer || null}
				/>
			</Field>
		</QuestionEntryEditorLayout>
	);
}
