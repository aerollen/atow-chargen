import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WrapUpStepComponent } from './wrap-up-step.component';

describe('WrapUpStepComponent', () => {
  let component: WrapUpStepComponent;
  let fixture: ComponentFixture<WrapUpStepComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WrapUpStepComponent]
    })
      .compileComponents();

    fixture = TestBed.createComponent(WrapUpStepComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
