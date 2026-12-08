import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { provideTestRules } from '../../../rules-engine/testing/fixtures';
import { WrapUpStepComponent } from './wrap-up-step.component';

describe('WrapUpStepComponent', () => {
  let component: WrapUpStepComponent;
  let fixture: ComponentFixture<WrapUpStepComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [WrapUpStepComponent],
      providers: [provideTestRules()],
    }).compileComponents();

    fixture = TestBed.createComponent(WrapUpStepComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('Reqs', []);
    fixture.componentRef.setInput('Exps', []); 
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});